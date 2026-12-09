import test from "node:test";
import assert from "node:assert/strict";
import { z } from "zod";
import { completeWithGroq, extractAndParseJSON } from "../src/utils/aiClient.js";
import { evaluatePlanEntitlement } from "../src/services/ai/aiUsage.service.js";
import {
  lifePlanInputSchema,
  adminQuotaSchema,
} from "../src/controllers/aiOsController.js";
import authMiddleware from "../src/middleware/authMiddleware.js";
import isAdmin from "../src/middleware/isAdmin.js";

function mockRes() {
  return {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
}

test("AI Personal Growth OS — Provider, Fallback, Quotas & Security", async (t) => {
  await t.test("completeWithGroq uses primary model (gpt-oss-120b) and returns token usage", async () => {
    const seenModels = [];
    const mockClient = {
      chat: {
        completions: {
          create: async ({ model }) => {
            seenModels.push(model);
            return {
              choices: [{ message: { content: '{"ok":true}' } }],
              usage: { prompt_tokens: 120, completion_tokens: 45, total_tokens: 165 },
            };
          },
        },
      },
    };

    const res = await completeWithGroq({
      messages: [{ role: "user", content: "hi" }],
      preferredModel: "openai/gpt-oss-120b",
      clientOverride: mockClient,
    });

    assert.equal(seenModels[0], "openai/gpt-oss-120b");
    assert.equal(res.fallbackUsed, false);
    assert.equal(res.usage.prompt_tokens, 120);
    assert.equal(res.usage.completion_tokens, 45);
    assert.equal(res.usage.total_tokens, 165);
  });

  await t.test("completeWithGroq handles HTTP 429 on primary and falls back to gpt-oss-20b", async () => {
    const calls = [];
    const mockClient = {
      chat: {
        completions: {
          create: async ({ model }) => {
            calls.push(model);
            if (model === "openai/gpt-oss-120b") {
              const err = new Error("Rate limit exceeded");
              err.status = 429;
              throw err;
            }
            return {
              choices: [{ message: { content: "Fallback response" } }],
              usage: { prompt_tokens: 50, completion_tokens: 20, total_tokens: 70 },
            };
          },
        },
      },
    };

    const res = await completeWithGroq({
      messages: [{ role: "user", content: "status" }],
      preferredModel: "openai/gpt-oss-120b",
      clientOverride: mockClient,
    });

    assert.equal(res.model, "openai/gpt-oss-20b");
    assert.equal(res.fallbackUsed, true);
    assert.equal(res.content, "Fallback response");
    assert.ok(calls.filter((m) => m === "openai/gpt-oss-120b").length === 3); // 1 initial + 2 retries
  });

  await t.test("extractAndParseJSON rejects malformed JSON and validates Zod schema", () => {
    const schema = z.object({ score: z.number() });
    assert.equal(extractAndParseJSON("not json at all", null, schema), null);
    assert.equal(extractAndParseJSON('{"score":"bad-type"}', null, schema), null);
    assert.deepEqual(extractAndParseJSON('```json\n{"score":92}\n```', null, schema), { score: 92 });
  });

  await t.test("Free vs Pro entitlement logic enforces quotas only when enabled", () => {
    const devConfig = {
      enforceQuotas: false,
      freeDailyLimit: 2,
      freeMonthlyLimit: 10,
      proDailyLimit: 50,
      proMonthlyLimit: 500,
      freeFeatures: ["chat"],
      proFeatures: ["chat", "growth_report", "fitness_intelligence"],
    };

    // Dev mode does not block
    const devFree = evaluatePlanEntitlement({
      plan: "free",
      featureKey: "growth_report",
      dailyUsed: 99,
      monthlyUsed: 99,
      config: devConfig,
    });
    assert.equal(devFree.allowed, true);

    // Enforced mode blocks Pro-only feature for Free user
    const enforcedConfig = { ...devConfig, enforceQuotas: true };
    const freeGrowth = evaluatePlanEntitlement({
      plan: "free",
      featureKey: "growth_report",
      dailyUsed: 0,
      monthlyUsed: 0,
      config: enforcedConfig,
    });
    assert.equal(freeGrowth.allowed, false);
    assert.equal(freeGrowth.featureAllowed, false);

    // Enforced mode blocks Free user over daily limit
    const freeDaily = evaluatePlanEntitlement({
      plan: "free",
      featureKey: "chat",
      dailyUsed: 2,
      monthlyUsed: 2,
      config: enforcedConfig,
    });
    assert.equal(freeDaily.allowed, false);

    // Pro user allowed for growth_report within quota
    const proGrowth = evaluatePlanEntitlement({
      plan: "pro",
      featureKey: "growth_report",
      dailyUsed: 5,
      monthlyUsed: 20,
      config: enforcedConfig,
    });
    assert.equal(proGrowth.allowed, true);
  });

  await t.test("Zod schemas validate Life Planner and Admin Quota inputs", () => {
    assert.equal(lifePlanInputSchema.safeParse({ goal: "Run 5k", timeframeDays: 14, dailyMinutes: 45 }).success, true);
    assert.equal(lifePlanInputSchema.safeParse({ goal: "x" }).success, false);
    assert.equal(adminQuotaSchema.safeParse({ enforceQuotas: true, freeDailyLimit: 20 }).success, true);
  });

  await t.test("Auth and Admin guards block unauthorized access", async () => {
    const req1 = { headers: {}, cookies: {} };
    const res1 = mockRes();
    await authMiddleware(req1, res1, () => {});
    assert.equal(res1.statusCode, 401);

    const req2 = { user: { role: "user", isAdmin: false } };
    const res2 = mockRes();
    isAdmin(req2, res2, () => {});
    assert.equal(res2.statusCode, 403);
  });
});
