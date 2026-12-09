import OpenAI from "openai";
import AIUsageLog from "../models/ai/AIUsageLog.js";
import { getTodayIST } from "./getTodayIST.js";

export const PRIMARY_MODEL = process.env.GROQ_MODEL || "openai/gpt-oss-120b";
export const FALLBACK_MODEL = process.env.GROQ_FALLBACK_MODEL || "openai/gpt-oss-20b";

const DEFAULT_TIMEOUT_MS = 25000;
const MAX_RETRIES_PER_MODEL = 2;

export function createGroqClient(timeoutMs = DEFAULT_TIMEOUT_MS) {
  const apiKey = process.env.GROQ_API_KEY;
  if (!apiKey) return null;
  return new OpenAI({
    apiKey,
    baseURL: "https://api.groq.com/openai/v1",
    timeout: timeoutMs,
    maxRetries: 0, // We manage bounded exponential backoff ourselves
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableError(err) {
  const status = err?.status || err?.statusCode;
  if (status === 429 || (status >= 500 && status < 600)) return true;
  const msg = String(err?.message || "").toLowerCase();
  return msg.includes("timeout") || msg.includes("rate limit") || msg.includes("econnreset");
}

async function recordTokenUsage({
  userId,
  requestType,
  model,
  fallbackUsed,
  usage,
  latencyMs,
  status,
  errorMessage = "",
}) {
  if (!userId) return;
  try {
    const today = getTodayIST();
    const inputTokens = Number(usage?.prompt_tokens || 0);
    const outputTokens = Number(usage?.completion_tokens || 0);
    const totalTokens = Number(usage?.total_tokens || inputTokens + outputTokens);

    await AIUsageLog.create({
      userId,
      requestType: requestType || "other",
      model,
      fallbackUsed: Boolean(fallbackUsed),
      inputTokens,
      outputTokens,
      totalTokens,
      latencyMs: Math.round(latencyMs),
      status,
      errorMessage: String(errorMessage || "").slice(0, 300),
      dateStr: today,
      monthKey: today.slice(0, 7),
    });
  } catch (logErr) {
    console.warn("[AI Usage Log] Failed to persist log:", logErr.message);
  }
}

/**
 * Executes a chat completion against Groq with:
 * - Configurable primary & fallback models (GPT-OSS 120B -> GPT-OSS 20B)
 * - Bounded request timeout
 * - Exponential backoff retry on 429 / transient errors
 * - Automatic token usage & latency logging
 */
export async function completeWithGroq({
  messages,
  temperature = 0.2,
  max_tokens = 1500,
  jsonMode = false,
  preferredModel = null,
  timeoutMs = DEFAULT_TIMEOUT_MS,
  userId = null,
  requestType = "other",
  clientOverride = null,
}) {
  const groq = clientOverride || createGroqClient(timeoutMs);
  if (!groq) {
    throw new Error("GROQ_API_KEY is not configured.");
  }

  const primary = preferredModel || process.env.GROQ_MODEL || PRIMARY_MODEL;
  const fallback = process.env.GROQ_FALLBACK_MODEL || FALLBACK_MODEL;
  const modelQueue = Array.from(new Set([primary, fallback].filter(Boolean)));

  const safeMaxTokens = Math.min(Math.max(Number(max_tokens) || 800, 64), 4000);
  let lastError = null;

  for (let mIdx = 0; mIdx < modelQueue.length; mIdx += 1) {
    const model = modelQueue[mIdx];
    const isFallback = mIdx > 0;

    for (let attempt = 0; attempt <= MAX_RETRIES_PER_MODEL; attempt += 1) {
      const startTs = Date.now();
      try {
        const payload = {
          model,
          messages,
          temperature,
          max_tokens: safeMaxTokens,
        };
        if (jsonMode) {
          payload.response_format = { type: "json_object" };
        }

        const completion = await groq.chat.completions.create(payload);
        const latencyMs = Date.now() - startTs;
        const content = completion.choices?.[0]?.message?.content?.trim() || "";
        const usage = completion.usage || {
          prompt_tokens: 0,
          completion_tokens: 0,
          total_tokens: 0,
        };

        await recordTokenUsage({
          userId,
          requestType,
          model,
          fallbackUsed: isFallback,
          usage,
          latencyMs,
          status: isFallback ? "fallback" : "success",
        });

        console.info(
          `[AI Provider] type=${requestType} model=${model} fallback=${isFallback} latency=${latencyMs}ms tokens=${usage.total_tokens || 0}`
        );

        return {
          model,
          fallbackUsed: isFallback,
          content,
          usage,
          latencyMs,
          completion,
        };
      } catch (err) {
        const latencyMs = Date.now() - startTs;
        lastError = err;
        const retryable = isRetryableError(err);
        const isRateLimited = err?.status === 429 || err?.statusCode === 429;

        console.warn(
          `[AI Provider] model=${model} attempt=${attempt + 1} failed (${err?.status || "err"}): ${err.message}`
        );

        if (retryable && attempt < MAX_RETRIES_PER_MODEL) {
          const backoffMs = Math.min(4000, 400 * Math.pow(2, attempt));
          await sleep(backoffMs);
          continue;
        }

        await recordTokenUsage({
          userId,
          requestType,
          model,
          fallbackUsed: isFallback,
          usage: null,
          latencyMs,
          status: isRateLimited ? "rate_limited" : "error",
          errorMessage: err.message,
        });
        break; // Move to fallback model
      }
    }
  }

  throw lastError || new Error("All Groq AI models failed to respond.");
}

/**
 * Parses JSON safely from an LLM response string, with optional Zod schema validation.
 */
export function extractAndParseJSON(rawContent, fallback = null, zodSchema = null) {
  if (!rawContent || typeof rawContent !== "string") {
    return fallback;
  }

  let clean = rawContent
    .replace(/^```json\s*/i, "")
    .replace(/^```\s*/i, "")
    .replace(/\s*```$/i, "")
    .trim();

  const firstBrace = clean.indexOf("{");
  const lastBrace = clean.lastIndexOf("}");
  if (firstBrace !== -1 && lastBrace > firstBrace) {
    clean = clean.substring(firstBrace, lastBrace + 1);
  }

  try {
    const parsed = JSON.parse(clean);
    if (zodSchema) {
      const checked = zodSchema.safeParse(parsed);
      if (!checked.success) {
        console.warn("[AI JSON Validation] Schema mismatch:", checked.error.issues?.[0]?.message);
        return fallback;
      }
      return checked.data;
    }
    return parsed;
  } catch (err) {
    console.error("[JSON Parse] Failed to parse JSON from AI output:", err.message);
    return fallback;
  }
}
