import { z } from "zod";

const objectIdRegex = /^[a-fA-F0-9]{24}$/;
const isoDateRegex = /^\d{4}-\d{2}-\d{2}$/;

const optionalObjectId = z
  .union([z.string().regex(objectIdRegex, "Invalid ID format"), z.literal(""), z.null()])
  .optional()
  .transform((v) => (v && v.length === 24 ? v : null));

export const createTransactionSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  description: z.string().trim().max(500).optional().default(""),
  amount: z.coerce.number().positive("Amount must be greater than 0").max(100_000_000),
  type: z.enum(["income", "expense"]),
  categoryId: optionalObjectId,
  categoryName: z.string().trim().min(1, "Category is required").max(60),
  subcategory: z.string().trim().max(60).optional().default(""),
  date: z.string().regex(isoDateRegex, "Date must be YYYY-MM-DD"),
  paymentMethod: z
    .enum(["upi", "card", "bank_transfer", "cash", "wallet", "other"])
    .optional()
    .default("upi"),
  accountId: optionalObjectId,
  merchant: z.string().trim().max(100).optional().default(""),
  tags: z.array(z.string().trim().max(30)).max(10).optional().default([]),
  notes: z.string().trim().max(1000).optional().default(""),
  status: z.enum(["completed", "pending", "cancelled"]).optional().default("completed"),
  isRecurring: z.boolean().optional().default(false),
  receiptRef: z.string().trim().max(300).optional().default(""),
});

export const updateTransactionSchema = createTransactionSchema.partial();

export const bulkTransactionSchema = z.object({
  ids: z.array(z.string().regex(objectIdRegex)).min(1).max(200),
  action: z.enum(["delete", "mark_completed", "mark_pending", "mark_cancelled"]),
});

export const importCsvTransactionsSchema = z.object({
  rows: z
    .array(
      z.object({
        title: z.string().trim().min(1).max(120),
        amount: z.coerce.number().positive().max(100_000_000),
        type: z.enum(["income", "expense"]),
        categoryName: z.string().trim().min(1).max(60),
        subcategory: z.string().trim().max(60).optional().default(""),
        date: z.string().regex(isoDateRegex),
        paymentMethod: z
          .enum(["upi", "card", "bank_transfer", "cash", "wallet", "other"])
          .optional()
          .default("other"),
        merchant: z.string().trim().max(100).optional().default(""),
        notes: z.string().trim().max(1000).optional().default(""),
      })
    )
    .min(1)
    .max(500),
  accountId: optionalObjectId,
  skipDuplicates: z.boolean().optional().default(true),
});

export const createCategorySchema = z.object({
  name: z.string().trim().min(1, "Category name is required").max(60),
  type: z.enum(["expense", "income"]),
  subcategories: z.array(z.string().trim().min(1).max(50)).max(25).optional().default([]),
});

export const updateCategorySchema = createCategorySchema.partial();

export const createAccountSchema = z.object({
  name: z.string().trim().min(1, "Account name is required").max(80),
  type: z.enum(["checking", "savings", "cash", "credit", "investment", "wallet"]).default("checking"),
  institution: z.string().trim().max(80).optional().default(""),
  balance: z.coerce.number().min(-100_000_000).max(100_000_000).default(0),
  currency: z.enum(["INR", "USD", "EUR", "GBP"]).optional().default("INR"),
  isDefault: z.boolean().optional().default(false),
});

export const updateAccountSchema = createAccountSchema.partial();

export const createBudgetSchema = z.object({
  name: z.string().trim().min(1, "Budget name is required").max(100),
  categoryName: z.string().trim().min(1).max(60).default("ALL"),
  periodType: z.enum(["monthly", "yearly", "custom"]).default("monthly"),
  amount: z.coerce.number().positive("Budget amount must be > 0").max(100_000_000),
  startDate: z.string().regex(isoDateRegex).nullable().optional().default(null),
  endDate: z.string().regex(isoDateRegex).nullable().optional().default(null),
  alertThreshold: z.coerce.number().min(10).max(100).optional().default(80),
  rolloverEnabled: z.boolean().optional().default(false),
  rolloverAmount: z.coerce.number().min(0).max(100_000_000).optional().default(0),
  isActive: z.boolean().optional().default(true),
});

export const updateBudgetSchema = createBudgetSchema.partial();

export const createRecurringSchema = z.object({
  title: z.string().trim().min(1, "Title is required").max(120),
  merchant: z.string().trim().max(100).optional().default(""),
  amount: z.coerce.number().positive().max(100_000_000),
  type: z.enum(["expense", "income"]).optional().default("expense"),
  categoryName: z.string().trim().min(1).max(60),
  subcategory: z.string().trim().max(60).optional().default(""),
  accountId: optionalObjectId,
  paymentMethod: z
    .enum(["upi", "card", "bank_transfer", "cash", "wallet", "other"])
    .optional()
    .default("upi"),
  kind: z
    .enum(["subscription", "utility", "rent", "loan", "salary", "other"])
    .optional()
    .default("subscription"),
  frequency: z
    .enum(["weekly", "biweekly", "monthly", "quarterly", "yearly"])
    .optional()
    .default("monthly"),
  nextDueDate: z.string().regex(isoDateRegex, "Next due date must be YYYY-MM-DD"),
  autoLog: z.boolean().optional().default(false),
  notes: z.string().trim().max(500).optional().default(""),
});

export const updateRecurringSchema = createRecurringSchema
  .extend({
    status: z.enum(["active", "paused", "cancelled"]).optional(),
  })
  .partial();

export const createGoalSchema = z.object({
  title: z.string().trim().min(1, "Goal title is required").max(100),
  category: z
    .enum(["emergency_fund", "vehicle", "travel", "education", "savings", "investment", "other"])
    .optional()
    .default("savings"),
  targetAmount: z.coerce.number().positive("Target amount must be > 0").max(1_000_000_000),
  currentAmount: z.coerce.number().min(0).max(1_000_000_000).optional().default(0),
  targetDate: z.string().regex(isoDateRegex, "Target date must be YYYY-MM-DD"),
  monthlyContribution: z.coerce.number().min(0).max(100_000_000).optional().default(0),
  accountId: optionalObjectId,
  notes: z.string().trim().max(500).optional().default(""),
});

export const updateGoalSchema = createGoalSchema
  .extend({
    status: z.enum(["active", "completed", "paused"]).optional(),
  })
  .partial();

export const contributeGoalSchema = z.object({
  amount: z.coerce.number().positive("Contribution must be > 0").max(100_000_000),
  note: z.string().trim().max(200).optional().default(""),
  date: z.string().regex(isoDateRegex).optional(),
});

export const updateSettingsSchema = z.object({
  currency: z.enum(["INR", "USD", "EUR", "GBP"]).optional(),
  monthlySavingsTarget: z.coerce.number().min(0).max(100_000_000).optional(),
  fiscalStartDay: z.coerce.number().int().min(1).max(28).optional(),
  budgetAlertsEnabled: z.boolean().optional(),
});

export const aiQuestionSchema = z.object({
  question: z.string().trim().min(2, "Question is required").max(500),
});
