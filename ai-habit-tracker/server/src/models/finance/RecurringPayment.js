import mongoose from "mongoose";

const recurringPaymentSchema = new mongoose.Schema(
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
      maxlength: 120,
    },
    merchant: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    type: {
      type: String,
      enum: ["expense", "income"],
      default: "expense",
    },
    categoryName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 60,
    },
    subcategory: {
      type: String,
      trim: true,
      maxlength: 60,
      default: "",
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FinanceAccount",
      default: null,
    },
    paymentMethod: {
      type: String,
      enum: ["upi", "card", "bank_transfer", "cash", "wallet", "other"],
      default: "upi",
    },
    kind: {
      type: String,
      enum: ["subscription", "utility", "rent", "loan", "salary", "other"],
      default: "subscription",
    },
    frequency: {
      type: String,
      enum: ["weekly", "biweekly", "monthly", "quarterly", "yearly"],
      default: "monthly",
    },
    nextDueDate: {
      type: Date,
      required: true,
      index: true,
    },
    lastProcessedDate: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: ["active", "paused", "cancelled"],
      default: "active",
    },
    autoLog: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
  },
  { timestamps: true }
);

recurringPaymentSchema.index({ userId: 1, status: 1, nextDueDate: 1 });

export default mongoose.model("RecurringPayment", recurringPaymentSchema);
