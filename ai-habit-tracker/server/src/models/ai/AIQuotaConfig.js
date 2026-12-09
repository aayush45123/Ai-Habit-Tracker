import mongoose from "mongoose";

const aiQuotaConfigSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "global",
      unique: true,
    },
    enforceQuotas: {
      type: Boolean,
      default: () => process.env.AI_ENFORCE_QUOTAS === "true",
    },
    freeDailyLimit: {
      type: Number,
      default: 15,
      min: 1,
    },
    freeMonthlyLimit: {
      type: Number,
      default: 200,
      min: 1,
    },
    proDailyLimit: {
      type: Number,
      default: 120,
      min: 1,
    },
    proMonthlyLimit: {
      type: Number,
      default: 2000,
      min: 1,
    },
    freeFeatures: {
      type: [String],
      default: ["chat", "life_coach", "weekly_review", "insights", "timetable", "nutrition"],
    },
    proFeatures: {
      type: [String],
      default: [
        "chat",
        "life_coach",
        "growth_report",
        "weekly_review",
        "fitness_intelligence",
        "finance_intelligence",
        "life_planner",
        "insights",
        "timetable",
        "nutrition",
      ],
    },
  },
  { timestamps: true }
);

export default mongoose.model("AIQuotaConfig", aiQuotaConfigSchema);
