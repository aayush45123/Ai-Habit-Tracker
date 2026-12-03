import express from "express";
import authMiddleware from "../middleware/authMiddleware.js";
import validate from "../middleware/validate.middleware.js";
import cacheMiddleware from "../middleware/cache.middleware.js";
import { aiLimiter } from "../middleware/rateLimiter.js";
import {
  createTransactionSchema,
  updateTransactionSchema,
  bulkTransactionSchema,
  importCsvTransactionsSchema,
  createCategorySchema,
  updateCategorySchema,
  createAccountSchema,
  updateAccountSchema,
  createBudgetSchema,
  updateBudgetSchema,
  createRecurringSchema,
  updateRecurringSchema,
  createGoalSchema,
  updateGoalSchema,
  contributeGoalSchema,
  updateSettingsSchema,
  aiQuestionSchema,
} from "../validators/finance.validator.js";
import {
  getOverview,
  getSummaryWidget,
  listTransactions,
  createTransaction,
  updateTransaction,
  deleteTransaction,
  duplicateTransaction,
  bulkTransactions,
  exportTransactionsCsv,
  importTransactionsCsv,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
  listAccounts,
  createAccount,
  updateAccount,
  deleteAccount,
  listBudgets,
  createBudget,
  updateBudget,
  deleteBudget,
  listRecurring,
  createRecurring,
  updateRecurring,
  deleteRecurring,
  logRecurringPaymentNow,
  listGoals,
  createGoal,
  updateGoal,
  contributeGoal,
  deleteGoal,
  getAnalytics,
  getAIInsightsHistory,
  generateAIReport,
  askAIQuestion,
  getSettings,
  updateSettings,
} from "../controllers/financeController.js";

const router = express.Router();

// All finance routes require strict JWT authentication
router.use(authMiddleware);

// Overview & Dashboard Widget
router.get("/overview", cacheMiddleware("finance", 60), getOverview);
router.get("/summary-widget", cacheMiddleware("finance", 60), getSummaryWidget);

// Analytics
router.get("/analytics", cacheMiddleware("finance", 60), getAnalytics);

// Transactions
router.get("/transactions", listTransactions);
router.get("/transactions/export/csv", exportTransactionsCsv);
router.post("/transactions", validate(createTransactionSchema), createTransaction);
router.post("/transactions/bulk", validate(bulkTransactionSchema), bulkTransactions);
router.post("/transactions/import/csv", validate(importCsvTransactionsSchema), importTransactionsCsv);
router.post("/transactions/:id/duplicate", duplicateTransaction);
router.put("/transactions/:id", validate(updateTransactionSchema), updateTransaction);
router.delete("/transactions/:id", deleteTransaction);

// Categories
router.get("/categories", listCategories);
router.post("/categories", validate(createCategorySchema), createCategory);
router.put("/categories/:id", validate(updateCategorySchema), updateCategory);
router.delete("/categories/:id", deleteCategory);

// Accounts / Wallets
router.get("/accounts", listAccounts);
router.post("/accounts", validate(createAccountSchema), createAccount);
router.put("/accounts/:id", validate(updateAccountSchema), updateAccount);
router.delete("/accounts/:id", deleteAccount);

// Budgets
router.get("/budgets", listBudgets);
router.post("/budgets", validate(createBudgetSchema), createBudget);
router.put("/budgets/:id", validate(updateBudgetSchema), updateBudget);
router.delete("/budgets/:id", deleteBudget);

// Recurring Payments & Subscriptions
router.get("/recurring", listRecurring);
router.post("/recurring", validate(createRecurringSchema), createRecurring);
router.put("/recurring/:id", validate(updateRecurringSchema), updateRecurring);
router.delete("/recurring/:id", deleteRecurring);
router.post("/recurring/:id/log-now", logRecurringPaymentNow);

// Financial Goals
router.get("/goals", listGoals);
router.post("/goals", validate(createGoalSchema), createGoal);
router.put("/goals/:id", validate(updateGoalSchema), updateGoal);
router.post("/goals/:id/contribute", validate(contributeGoalSchema), contributeGoal);
router.delete("/goals/:id", deleteGoal);

// AI Financial Intelligence (Rate-limited)
router.get("/ai/insights", getAIInsightsHistory);
router.post("/ai/report", aiLimiter, generateAIReport);
router.post("/ai/ask", aiLimiter, validate(aiQuestionSchema), askAIQuestion);

// Settings
router.get("/settings", getSettings);
router.put("/settings", validate(updateSettingsSchema), updateSettings);

export default router;
