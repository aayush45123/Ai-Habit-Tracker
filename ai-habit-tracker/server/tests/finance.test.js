import test from "node:test";
import assert from "node:assert/strict";
import authMiddleware from "../src/middleware/authMiddleware.js";
import {
  createTransactionSchema,
  createBudgetSchema,
  createRecurringSchema,
  createGoalSchema,
  aiQuestionSchema,
} from "../src/validators/finance.validator.js";
import {
  roundMoney,
  toCents,
  fromCents,
  advanceDueDate,
  annualizeAmount,
  monthlyEquivalent,
  evaluateBudgetMetrics,
  computeFinancialHealthScore,
} from "../src/services/finance/financeAnalytics.service.js";
import { deleteTransaction } from "../src/controllers/financeController.js";
import FinanceTransaction from "../src/models/finance/FinanceTransaction.js";

function mockRes() {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
}

test("Finance Module — Validation, Calculations, Recurring & Auth Isolation", async (t) => {
  await t.test("Monetary helpers avoid floating-point drift", () => {
    assert.equal(roundMoney(0.1 + 0.2), 0.3);
    assert.equal(toCents(19.99), 1999);
    assert.equal(fromCents(1999), 19.99);
  });

  await t.test("Zod transaction validator rejects negative amounts and bad dates", () => {
    const bad = createTransactionSchema.safeParse({
      title: "Lunch",
      amount: -50,
      type: "expense",
      categoryName: "Food & Dining",
      date: "2026/12/01",
    });
    assert.equal(bad.success, false);

    const good = createTransactionSchema.safeParse({
      title: "Team Lunch",
      amount: 450.75,
      type: "expense",
      categoryName: "Food & Dining",
      date: "2026-12-01",
    });
    assert.equal(good.success, true);
  });

  await t.test("Zod budget, recurring, goal, and AI schemas validate strictly", () => {
    assert.equal(
      createBudgetSchema.safeParse({ name: "Dining", amount: 5000, categoryName: "Food & Dining" }).success,
      true
    );
    assert.equal(
      createBudgetSchema.safeParse({ name: "Bad", amount: 0 }).success,
      false
    );
    assert.equal(
      createRecurringSchema.safeParse({
        title: "Internet",
        amount: 999,
        categoryName: "Utilities",
        nextDueDate: "2026-12-10",
      }).success,
      true
    );
    assert.equal(
      createGoalSchema.safeParse({
        title: "Emergency",
        targetAmount: 100000,
        targetDate: "2027-06-01",
      }).success,
      true
    );
    assert.equal(aiQuestionSchema.safeParse({ question: "" }).success, false);
  });

  await t.test("Budget engine calculates utilization, velocity, projection, and overrun", () => {
    const budget = {
      _id: "b1",
      name: "Food Cap",
      categoryName: "Food & Dining",
      periodType: "monthly",
      amount: 10000,
      alertThreshold: 80,
      rolloverEnabled: true,
      rolloverAmount: 2000,
    };
    // Effective limit = 12000; 15 days elapsed of 30; spent = 10000 (83.3% -> warning, projected 20000 -> overrun)
    const metrics = evaluateBudgetMetrics(budget, 10000, 8500, "2026-11-15");
    assert.equal(metrics.effectiveLimit, 12000);
    assert.equal(metrics.remaining, 2000);
    assert.equal(metrics.utilizationPct, 83.3);
    assert.equal(metrics.isWarning, true);
    assert.equal(metrics.isOverrun, false);
    assert.equal(metrics.isProjectedOverrun, true);
    assert.equal(metrics.prevSpent, 8500);
  });

  await t.test("Recurring date advancement and annualization compute accurately", () => {
    const base = new Date("2026-01-15T12:00:00Z");
    assert.equal(advanceDueDate(base, "weekly").toISOString().slice(0, 10), "2026-01-22");
    assert.equal(advanceDueDate(base, "biweekly").toISOString().slice(0, 10), "2026-01-29");
    assert.equal(advanceDueDate(base, "monthly").toISOString().slice(0, 10), "2026-02-15");
    assert.equal(advanceDueDate(base, "yearly").toISOString().slice(0, 10), "2027-01-15");

    assert.equal(annualizeAmount(1000, "monthly"), 12000);
    assert.equal(annualizeAmount(500, "quarterly"), 2000);
    assert.equal(monthlyEquivalent(12000, "yearly"), 1000);
  });

  await t.test("Financial Health Score grades healthy vs stressed profiles", () => {
    const healthy = computeFinancialHealthScore({
      savingsRatePct: 30,
      budgetOverrunCount: 0,
      totalBudgets: 3,
      activeGoalsCount: 2,
      avgGoalProgressPct: 80,
      recurringToIncomePct: 25,
    });
    assert.ok(healthy.score >= 85);
    assert.equal(healthy.grade, "Excellent");

    const stressed = computeFinancialHealthScore({
      savingsRatePct: -5,
      budgetOverrunCount: 3,
      totalBudgets: 3,
      activeGoalsCount: 0,
      avgGoalProgressPct: 0,
      recurringToIncomePct: 85,
    });
    assert.ok(stressed.score < 40);
    assert.equal(stressed.grade, "Needs Attention");
  });

  await t.test("authMiddleware blocks unauthenticated requests to finance endpoints", async () => {
    const req = { headers: {}, cookies: {} };
    const res = mockRes();
    let nextCalled = false;
    await authMiddleware(req, res, () => {
      nextCalled = true;
    });
    assert.equal(nextCalled, false);
    assert.equal(res.statusCode, 401);
  });

  await t.test("User-level authorization scopes deleteTransaction strictly by userId", async () => {
    const originalFindOneAndDelete = FinanceTransaction.findOneAndDelete;
    let capturedQuery = null;
    FinanceTransaction.findOneAndDelete = async (query) => {
      capturedQuery = query;
      return null;
    };

    try {
      const req = {
        user: { _id: "user_A_123" },
        params: { id: "656f1a1a1a1a1a1a1a1a1a1a" },
      };
      const res = mockRes();
      await deleteTransaction(req, res);

      assert.deepEqual(capturedQuery, {
        _id: "656f1a1a1a1a1a1a1a1a1a1a",
        userId: "user_A_123",
      });
      assert.equal(res.statusCode, 404);
    } finally {
      FinanceTransaction.findOneAndDelete = originalFindOneAndDelete;
    }
  });
});
