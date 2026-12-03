import mongoose from "mongoose";

const financeSettingsSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
      unique: true,
    },
    currency: {
      type: String,
      enum: ["INR", "USD", "EUR", "GBP"],
      default: "INR",
    },
    monthlySavingsTarget: {
      type: Number,
      default: 0,
      min: 0,
    },
    fiscalStartDay: {
      type: Number,
      min: 1,
      max: 28,
      default: 1,
    },
    budgetAlertsEnabled: {
      type: Boolean,
      default: true,
    },
  },
  { timestamps: true }
);

export default mongoose.model("FinanceSettings", financeSettingsSchema);
