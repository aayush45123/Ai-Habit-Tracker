import mongoose from "mongoose";

const financeAccountSchema = new mongoose.Schema(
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
      maxlength: 80,
    },
    type: {
      type: String,
      enum: ["checking", "savings", "cash", "credit", "investment", "wallet"],
      default: "checking",
    },
    institution: {
      type: String,
      trim: true,
      maxlength: 80,
      default: "",
    },
    balance: {
      type: Number,
      default: 0,
    },
    currency: {
      type: String,
      trim: true,
      uppercase: true,
      default: "INR",
      maxlength: 6,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isArchived: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

financeAccountSchema.index({ userId: 1, isArchived: 1 });

export default mongoose.model("FinanceAccount", financeAccountSchema);
