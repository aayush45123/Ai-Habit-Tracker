import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import isAdmin from "../middleware/isAdmin.js";
import validate from "../middleware/validate.middleware.js";
import { aiLimiter } from "../middleware/rateLimiter.js";
import {
  lifePlanInputSchema,
  applyLifePlanSchema,
  adminQuotaSchema,
  getLifeCoach,
  getGrowthIntelligence,
  getWeeklyReviews,
  createWeeklyReview,
  getFitnessIntelligence,
  createLifePlan,
  confirmApplyLifePlan,
  getMyAIUsage,
  getAdminAIUsage,
  updateAdminAIQuotas,
} from "../controllers/aiOsController.js";

const router = express.Router();

router.use(authMiddleware);

// User AI Intelligence Endpoints
router.get("/life-coach", aiLimiter, getLifeCoach);
router.get("/growth-intelligence", aiLimiter, getGrowthIntelligence);
router.get("/weekly-reviews", getWeeklyReviews);
router.post("/weekly-reviews/generate", aiLimiter, createWeeklyReview);
router.get("/fitness-intelligence", aiLimiter, getFitnessIntelligence);
router.post("/life-planner/generate", aiLimiter, validate(lifePlanInputSchema), createLifePlan);
router.post("/life-planner/apply", validate(applyLifePlanSchema), confirmApplyLifePlan);
router.get("/usage", getMyAIUsage);

// Admin AI Usage & Quota Configuration
router.get("/admin/usage", isAdmin, getAdminAIUsage);
router.put("/admin/quotas", isAdmin, validate(adminQuotaSchema), updateAdminAIQuotas);

export default router;
