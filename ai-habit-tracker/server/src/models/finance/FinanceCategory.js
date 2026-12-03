import mongoose from "mongoose";

const financeCategorySchema = new mongoose.Schema(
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
      maxlength: 60,
    },
    type: {
      type: String,
      enum: ["expense", "income"],
      required: true,
    },
    subcategories: {
      type: [String],
      default: [],
    },
    isSystem: {
      type: Boolean,
      default: false,
    },
  },
  { timestamps: true }
);

financeCategorySchema.index({ userId: 1, type: 1, name: 1 }, { unique: true });

export default mongoose.model("FinanceCategory", financeCategorySchema);
