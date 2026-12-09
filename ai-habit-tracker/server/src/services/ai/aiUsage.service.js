import AIUsageLog from "../../models/ai/AIUsageLog.js";
import AIQuotaConfig from "../../models/ai/AIQuotaConfig.js";
import User from "../../models/User.js";
import { getTodayIST } from "../../utils/getTodayIST.js";

/**
 * Pure entitlement evaluation helper (unit-testable without DB).
 */
export function evaluatePlanEntitlement({
  plan = "free",
  featureKey,
  dailyUsed = 0,
  monthlyUsed = 0,
  config,
}) {
  const normalizedPlan = plan === "pro" ? "pro" : "free";
  const enforce = Boolean(config?.enforceQuotas);

  const dailyLimit =
    normalizedPlan === "pro" ? config?.proDailyLimit ?? 120 : config?.freeDailyLimit ?? 15;
  const monthlyLimit =
    normalizedPlan === "pro" ? config?.proMonthlyLimit ?? 2000 : config?.freeMonthlyLimit ?? 200;

  const allowedFeatures =
    normalizedPlan === "pro"
      ? config?.proFeatures || []
      : config?.freeFeatures || [];

  const featureAllowed =
    !featureKey || allowedFeatures.length === 0 || allowedFeatures.includes(featureKey);

  let allowed = true;
  let reason = "";

  if (enforce) {
    if (!featureAllowed) {
      allowed = false;
      reason = `Feature '${featureKey}' requires a Pro plan.`;
    } else if (dailyUsed >= dailyLimit) {
      allowed = false;
      reason = `Daily AI quota reached (${dailyUsed}/${dailyLimit}). Upgrade to Pro for higher allowance.`;
    } else if (monthlyUsed >= monthlyLimit) {
      allowed = false;
      reason = `Monthly AI quota reached (${monthlyUsed}/${monthlyLimit}).`;
    }
  }

  return {
    allowed,
    reason,
    plan: normalizedPlan,
    enforceQuotas: enforce,
    featureAllowed,
    usage: {
      dailyUsed,
      dailyLimit,
      monthlyUsed,
      monthlyLimit,
    },
  };
}

export async function getOrCreateQuotaConfig() {
  let cfg = await AIQuotaConfig.findOne({ key: "global" }).lean();
  if (!cfg) {
    cfg = await AIQuotaConfig.create({
      key: "global",
      enforceQuotas: process.env.AI_ENFORCE_QUOTAS === "true",
    });
    cfg = cfg.toObject();
  }
  return cfg;
}

/**
 * Server-side entitlement check (never trusts plan from frontend).
 */
export async function checkAIEntitlement(userId, featureKey) {
  const today = getTodayIST();
  const monthKey = today.slice(0, 7);

  const [user, config, dailyUsed, monthlyUsed] = await Promise.all([
    User.findById(userId).select("plan role isAdmin").lean(),
    getOrCreateQuotaConfig(),
    AIUsageLog.countDocuments({ userId, dateStr: today, status: { $in: ["success", "fallback"] } }),
    AIUsageLog.countDocuments({ userId, monthKey, status: { $in: ["success", "fallback"] } }),
  ]);

  const plan = user?.plan === "pro" || user?.isAdmin || user?.role === "admin" ? "pro" : "free";

  return evaluatePlanEntitlement({
    plan,
    featureKey,
    dailyUsed,
    monthlyUsed,
    config,
  });
}

export async function getUserAIUsageSummary(userId) {
  const today = getTodayIST();
  const monthKey = today.slice(0, 7);

  const [entitlement, tokenAgg, recentLogs] = await Promise.all([
    checkAIEntitlement(userId, null),
    AIUsageLog.aggregate([
      { $match: { userId, monthKey } },
      {
        $group: {
          _id: null,
          inputTokens: { $sum: "$inputTokens" },
          outputTokens: { $sum: "$outputTokens" },
          totalTokens: { $sum: "$totalTokens" },
          totalCalls: { $sum: 1 },
          avgLatencyMs: { $avg: "$latencyMs" },
        },
      },
    ]),
    AIUsageLog.find({ userId })
      .sort({ createdAt: -1 })
      .limit(15)
      .select("requestType model fallbackUsed inputTokens outputTokens totalTokens latencyMs status createdAt")
      .lean(),
  ]);

  const tokens = tokenAgg[0] || {
    inputTokens: 0,
    outputTokens: 0,
    totalTokens: 0,
    totalCalls: 0,
    avgLatencyMs: 0,
  };

  return {
    ...entitlement,
    monthlyTokens: {
      inputTokens: tokens.inputTokens,
      outputTokens: tokens.outputTokens,
      totalTokens: tokens.totalTokens,
      totalCalls: tokens.totalCalls,
      avgLatencyMs: Math.round(tokens.avgLatencyMs || 0),
    },
    recentLogs,
  };
}

export async function getAdminAIUsageStats() {
  const today = getTodayIST();
  const monthKey = today.slice(0, 7);

  const [config, byModel, byType, totals] = await Promise.all([
    getOrCreateQuotaConfig(),
    AIUsageLog.aggregate([
      { $match: { monthKey } },
      {
        $group: {
          _id: "$model",
          calls: { $sum: 1 },
          totalTokens: { $sum: "$totalTokens" },
          inputTokens: { $sum: "$inputTokens" },
          outputTokens: { $sum: "$outputTokens" },
          avgLatencyMs: { $avg: "$latencyMs" },
        },
      },
    ]),
    AIUsageLog.aggregate([
      { $match: { monthKey } },
      {
        $group: {
          _id: "$requestType",
          calls: { $sum: 1 },
          totalTokens: { $sum: "$totalTokens" },
        },
      },
      { $sort: { calls: -1 } },
    ]),
    AIUsageLog.aggregate([
      { $match: { monthKey } },
      {
        $group: {
          _id: null,
          totalCalls: { $sum: 1 },
          totalTokens: { $sum: "$totalTokens" },
          inputTokens: { $sum: "$inputTokens" },
          outputTokens: { $sum: "$outputTokens" },
          fallbackCount: { $sum: { $cond: ["$fallbackUsed", 1, 0] } },
          errorCount: { $sum: { $cond: [{ $eq: ["$status", "error"] }, 1, 0] } },
        },
      },
    ]),
  ]);

  return {
    config,
    monthKey,
    totals: totals[0] || {
      totalCalls: 0,
      totalTokens: 0,
      inputTokens: 0,
      outputTokens: 0,
      fallbackCount: 0,
      errorCount: 0,
    },
    byModel,
    byType,
  };
}

export async function updateAdminQuotaConfig(updates) {
  const allowed = [
    "enforceQuotas",
    "freeDailyLimit",
    "freeMonthlyLimit",
    "proDailyLimit",
    "proMonthlyLimit",
    "freeFeatures",
    "proFeatures",
  ];
  const safeSet = {};
  for (const k of allowed) {
    if (updates[k] !== undefined) safeSet[k] = updates[k];
  }

  return AIQuotaConfig.findOneAndUpdate(
    { key: "global" },
    { $set: safeSet },
    { new: true, upsert: true, runValidators: true }
  );
}
