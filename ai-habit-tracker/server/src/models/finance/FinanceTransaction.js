import mongoose from "mongoose";

const financeTransactionSchema = new mongoose.Schema(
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
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: "",
    },
    amount: {
      type: Number,
      required: true,
      min: 0.01,
    },
    type: {
      type: String,
      enum: ["income", "expense"],
      required: true,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FinanceCategory",
      default: null,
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
    date: {
      type: Date,
      required: true,
      index: true,
    },
    dateStr: {
      type: String,
      required: true,
      index: true,
    },
    paymentMethod: {
      type: String,
      enum: ["upi", "card", "bank_transfer", "cash", "wallet", "other"],
      default: "upi",
    },
    accountId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "FinanceAccount",
      default: null,
    },
    merchant: {
      type: String,
      trim: true,
      maxlength: 100,
      default: "",
    },
    tags: {
      type: [String],
      default: [],
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: "",
    },
    status: {
      type: String,
      enum: ["completed", "pending", "cancelled"],
      default: "completed",
    },
    isRecurring: {
      type: Boolean,
      default: false,
    },
    recurringId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "RecurringPayment",
      default: null,
    },
    recurringOccurrenceKey: {
      type: String,
      default: undefined,
    },
    receiptRef: {
      type: String,
      trim: true,
      maxlength: 300,
      default: "",
    },
    importHash: {
      type: String,
      default: undefined,
    },
  },
  { timestamps: true }
);

financeTransactionSchema.index({ userId: 1, date: -1 });
financeTransactionSchema.index({ userId: 1, type: 1, date: -1 });
financeTransactionSchema.index({ userId: 1, categoryName: 1, date: -1 });
financeTransactionSchema.index(
  { userId: 1, recurringOccurrenceKey: 1 },
  {
    unique: true,
    partialFilterExpression: { recurringOccurrenceKey: { $type: "string" } },
  }
);
financeTransactionSchema.index(
  { userId: 1, importHash: 1 },
  { sparse: true }
);

export default mongoose.model("FinanceTransaction", financeTransactionSchema);
