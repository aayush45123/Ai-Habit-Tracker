import mongoose from "mongoose";

const contributionSchema = new mongoose.Schema(
  {
    amount: { type: Number, required: true, min: 0.01 },
    date: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 200, default: "" },
  },
  { _id: true }
);

const financeGoalSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    category: {
      type: String,
      enum: ["emergency_fund", "vehicle", "travel", "education", "savings", "investment", "other"],
      default: "savings",
    },
    targetAmount: {
      type: Number,
      required: true,
      min: 1,
    },
    currentAmount: {
      type: Number,
      default: 0,
      min: 0,
    },
    targetDate: {
      type: Date,
      required: true,
    },
    monthlyContribution: {
      type: Number,
      default: 0,
      min: 0,
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FinanceAccount",
      default: null,
    },
    status: {
      type: String,
      enum: ["active", "completed", "paused"],
      default: "active",
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    contributions: {
      type: [contributionSchema],
      default: [],
    },
  },
  { timestamps: true }
);

financeGoalSchema.index({ userId: 1, status: 1 });

export default mongoose.model("FinanceGoal", financeGoalSchema);
