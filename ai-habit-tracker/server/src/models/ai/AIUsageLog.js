import mongoose from "mongoose";

const aiUsageLogSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    requestType: {
      type: String,
      required: true,
      enum: [
        "life_coach",
        "growth_report",
        "weekly_review",
        "fitness_intelligence",
        "finance_intelligence",
        "life_planner",
        "chat",
        "timetable",
        "insights",
        "nutrition",
        "other",
      ],
      default: "other",
    },
    model: {
      type: String,
      required: true,
      trim: true,
    },
    fallbackUsed: {
      type: Boolean,
      default: false,
    },
    inputTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    outputTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalTokens: {
      type: Number,
      default: 0,
      min: 0,
    },
    latencyMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    status: {
      type: String,
      enum: ["success", "fallback", "rate_limited", "error"],
      default: "success",
    },
    errorMessage: {
      type: String,
      default: "",
      maxlength: 300,
    },
    dateStr: {
      type: String,
      required: true,
      index: true,
    },
    monthKey: {
      type: String,
      required: true,
      index: true,
    },
  },
  { timestamps: true }
);

aiUsageLogSchema.index({ userId: 1, dateStr: 1 });
aiUsageLogSchema.index({ userId: 1, monthKey: 1 });
aiUsageLogSchema.index({ createdAt: -1 });

export default mongoose.model("AIUsageLog", aiUsageLogSchema);
