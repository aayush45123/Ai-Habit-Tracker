import mongoose from "mongoose";

const financeInsightSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    kind: {
      type: String,
      enum: ["monthly_report", "qa"],
      required: true,
    },
    question: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    answer: {
      type: String,
      default: "",
    },
    reportData: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    periodKey: {
      type: String,
      default: "",
    },
  },
  { timestamps: true }
);

financeInsightSchema.index({ userId: 1, kind: 1, createdAt: -1 });

export default mongoose.model("FinanceInsight", financeInsightSchema);
