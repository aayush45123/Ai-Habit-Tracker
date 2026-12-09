import { z } from "zod";
import {
  getDailyLifeCoaching,
  generateGrowthIntelligenceReport,
  generateWeeklyReview,
  listWeeklyReviews,
  generateFitnessIntelligence,
  generateLifePlan,
  applyLifePlanTasks,
} from "../services/ai/personalGrowthAI.service.js";
import {
  checkAIEntitlement,
  getUserAIUsageSummary,
  getAdminAIUsageStats,
  updateAdminQuotaConfig,
} from "../services/ai/aiUsage.service.js";

export const lifePlanInputSchema = z.object({
  goal: z.string().trim().min(3, "Goal is required").max(300),
  timeframeDays: z.coerce.number().int().min(3).max(30).optional().default(7),
  dailyMinutes: z.coerce.number().int().min(15).max(480).optional().default(60),
});

export const applyLifePlanSchema = z.object({
  tasks: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
        startTime: z.string().regex(/^\d{2}:\d{2}$/),
        endTime: z.string().regex(/^\d{2}:\d{2}$/),
        category: z.string().optional().default("other"),
        priority: z.enum(["low", "medium", "high"]).optional().default("medium"),
      })
    )
    .min(1)
    .max(14),
});

export const adminQuotaSchema = z.object({
  enforceQuotas: z.boolean().optional(),
  freeDailyLimit: z.coerce.number().int().min(1).max(10000).optional(),
  freeMonthlyLimit: z.coerce.number().int().min(1).max(100000).optional(),
  proDailyLimit: z.coerce.number().int().min(1).max(50000).optional(),
  proMonthlyLimit: z.coerce.number().int().min(1).max(500000).optional(),
  freeFeatures: z.array(z.string()).optional(),
  proFeatures: z.array(z.string()).optional(),
});

async function guardEntitlement(req, res, featureKey) {
  const entitlement = await checkAIEntitlement(req.user._id, featureKey);
  if (!entitlement.allowed) {
    res.status(429).json({
      message: entitlement.reason,
      upgradeRequired: true,
      entitlement,
    });
    return false;
  }
  return true;
}

export const getLifeCoach = async (req, res) => {
  try {
    const force = req.query.refresh === "true";
    if (force && !(await guardEntitlement(req, res, "life_coach"))) return;
    const result = await getDailyLifeCoaching(req.user._id, force);
    return res.json(result);
  } catch (err) {
    console.error("getLifeCoach error:", err.message);
    return res.status(500).json({ message: "Failed to load daily AI coaching" });
  }
};

export const getGrowthIntelligence = async (req, res) => {
  try {
    const force = req.query.refresh === "true";
    if (force && !(await guardEntitlement(req, res, "growth_report"))) return;
    const result = await generateGrowthIntelligenceReport(req.user._id, force);
    return res.json(result);
  } catch (err) {
    console.error("getGrowthIntelligence error:", err.message);
    return res.status(500).json({ message: "Failed to generate growth intelligence report" });
  }
};

export const getWeeklyReviews = async (req, res) => {
  try {
    const data = await listWeeklyReviews(req.user._id, {
      page: req.query.page,
      limit: req.query.limit,
    });
    return res.json(data);
  } catch (err) {
    console.error("getWeeklyReviews error:", err.message);
    return res.status(500).json({ message: "Failed to fetch weekly reviews" });
  }
};

export const createWeeklyReview = async (req, res) => {
  try {
    const force = req.body?.forceRefresh === true;
    if (force && !(await guardEntitlement(req, res, "weekly_review"))) return;
    const result = await generateWeeklyReview(req.user._id, { forceRefresh: force });
    return res.json(result);
  } catch (err) {
    console.error("createWeeklyReview error:", err.message);
    return res.status(500).json({ message: "Failed to generate weekly review" });
  }
};

export const getFitnessIntelligence = async (req, res) => {
  try {
    const force = req.query.refresh === "true";
    if (force && !(await guardEntitlement(req, res, "fitness_intelligence"))) return;
    const result = await generateFitnessIntelligence(req.user._id, force);
    return res.json(result);
  } catch (err) {
    console.error("getFitnessIntelligence error:", err.message);
    return res.status(500).json({ message: "Failed to generate fitness intelligence" });
  }
};

export const createLifePlan = async (req, res) => {
  try {
    if (!(await guardEntitlement(req, res, "life_planner"))) return;
    const result = await generateLifePlan(req.user._id, req.body);
    return res.json(result);
  } catch (err) {
    console.error("createLifePlan error:", err.message);
    return res.status(500).json({ message: "Failed to generate life plan" });
  }
};

export const confirmApplyLifePlan = async (req, res) => {
  try {
    const created = await applyLifePlanTasks(req.user._id, req.body.tasks);
    return res.status(201).json({
      message: `${created.length} planned tasks added to Daily Planner.`,
      tasks: created,
    });
  } catch (err) {
    console.error("confirmApplyLifePlan error:", err.message);
    return res.status(500).json({ message: "Failed to apply planned tasks" });
  }
};

export const getMyAIUsage = async (req, res) => {
  try {
    const summary = await getUserAIUsageSummary(req.user._id);
    return res.json(summary);
  } catch (err) {
    console.error("getMyAIUsage error:", err.message);
    return res.status(500).json({ message: "Failed to load AI usage summary" });
  }
};

export const getAdminAIUsage = async (req, res) => {
  try {
    const stats = await getAdminAIUsageStats();
    return res.json(stats);
  } catch (err) {
    console.error("getAdminAIUsage error:", err.message);
    return res.status(500).json({ message: "Failed to load admin AI usage stats" });
  }
};

export const updateAdminAIQuotas = async (req, res) => {
  try {
    const config = await updateAdminQuotaConfig(req.body);
    return res.json({ config });
  } catch (err) {
    console.error("updateAdminAIQuotas error:", err.message);
    return res.status(500).json({ message: "Failed to update AI quota config" });
  }
};
