import mongoose from "mongoose";

const financeBudgetSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    categoryName: {
      type: String,
      required: true,
      trim: true,
      default: "ALL",
      maxlength: 60,
    },
    periodType: {
      type: String,
      enum: ["monthly", "yearly", "custom"],
      default: "monthly",
    },
    amount: {
      type: Number,
      required: true,
      min: 1,
    },
    startDate: {
      type: Date,
      default: null,
    },
    endDate: {
      type: Date,
      default: null,
    },
    alertThreshold: {
      type: Number,
      min: 10,
      max: 100,
      default: 80,
    },
    rolloverEnabled: {
      type: Boolean,
      default: false,
    },
    rolloverAmount: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

financeBudgetSchema.index({ userId: 1, isActive: 1 });

export default mongoose.model("FinanceBudget", financeBudgetSchema);
