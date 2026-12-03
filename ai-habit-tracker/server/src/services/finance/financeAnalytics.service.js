import FinanceTransaction from "../../models/finance/FinanceTransaction.js";
import FinanceAccount from "../../models/finance/FinanceAccount.js";
import FinanceBudget from "../../models/finance/FinanceBudget.js";
import RecurringPayment from "../../models/finance/RecurringPayment.js";
import FinanceGoal from "../../models/finance/FinanceGoal.js";
import { getTodayIST } from "../../utils/getTodayIST.js";

/** Round to 2 decimal places using integer minor-unit arithmetic */
export function roundMoney(val) {
  return Math.round((Number(val) || 0) * 100) / 100;
}

export function toCents(val) {
  return Math.round((Number(val) || 0) * 100);
}

export function fromCents(cents) {
  return Math.round(cents) / 100;
}

/** Advance a recurring due date by its configured frequency */
export function advanceDueDate(currentDate, frequency) {
  const next = new Date(currentDate);
  switch (frequency) {
    case "weekly":
      next.setUTCDate(next.getUTCDate() + 7);
      break;
    case "biweekly":
      next.setUTCDate(next.getUTCDate() + 14);
      break;
    case "quarterly":
      next.setUTCMonth(next.getUTCMonth() + 3);
      break;
    case "yearly":
      next.setUTCFullYear(next.getUTCFullYear() + 1);
      break;
    case "monthly":
    default:
      next.setUTCMonth(next.getUTCMonth() + 1);
      break;
  }
  return next;
}

/** Estimate annualized cost for any recurring frequency */
export function annualizeAmount(amount, frequency) {
  const cents = toCents(amount);
  const multiplier =
    frequency === "weekly"
      ? 52
      : frequency === "biweekly"
        ? 26
        : frequency === "quarterly"
          ? 4
          : frequency === "yearly"
            ? 1
            : 12;
  return fromCents(cents * multiplier);
}

/** Monthly normalized cost for recurring summary */
export function monthlyEquivalent(amount, frequency) {
  return roundMoney(annualizeAmount(amount, frequency) / 12);
}

/**
 * Compute date range bounds for a budget period
 */
export function getBudgetPeriodBounds(budget, referenceDateStr = getTodayIST()) {
  const [year, month] = referenceDateStr.split("-").map(Number);
  if (budget.periodType === "yearly") {
    const start = new Date(Date.UTC(year, 0, 1, 0, 0, 0));
    const end = new Date(Date.UTC(year, 11, 31, 23, 59, 59, 999));
    const prevStart = new Date(Date.UTC(year - 1, 0, 1, 0, 0, 0));
    const prevEnd = new Date(Date.UTC(year - 1, 11, 31, 23, 59, 59, 999));
    return { start, end, prevStart, prevEnd, totalDays: 365 };
  }
  if (budget.periodType === "custom" && budget.startDate && budget.endDate) {
    const start = new Date(budget.startDate);
    const end = new Date(budget.endDate);
    end.setUTCHours(23, 59, 59, 999);
    const spanMs = Math.max(86400000, end.getTime() - start.getTime());
    const prevEnd = new Date(start.getTime() - 1);
    const prevStart = new Date(prevEnd.getTime() - spanMs);
    const totalDays = Math.max(1, Math.ceil(spanMs / 86400000));
    return { start, end, prevStart, prevEnd, totalDays };
  }
  // Monthly (default)
  const start = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const end = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  const prevStart = new Date(Date.UTC(year, month - 2, 1, 0, 0, 0));
  const prevEnd = new Date(Date.UTC(year, month - 1, 0, 23, 59, 59, 999));
  const totalDays = end.getUTCDate();
  return { start, end, prevStart, prevEnd, totalDays };
}

/**
 * Evaluate a single budget's utilization, velocity, projected month-end spend,
 * overrun status, rollover, and previous period comparison.
 */
export function evaluateBudgetMetrics(budget, periodSpent, prevPeriodSpent, referenceDateStr = getTodayIST()) {
  const { start, end, totalDays } = getBudgetPeriodBounds(budget, referenceDateStr);
  const now = new Date(`${referenceDateStr}T12:00:00Z`);
  const elapsedDays = Math.max(
    1,
    Math.min(
      totalDays,
      Math.floor((Math.min(now.getTime(), end.getTime()) - start.getTime()) / 86400000) + 1
    )
  );

  const effectiveLimitCents =
    toCents(budget.amount) + (budget.rolloverEnabled ? toCents(budget.rolloverAmount || 0) : 0);
  const spentCents = toCents(periodSpent);
  const remainingCents = effectiveLimitCents - spentCents;
  const utilizationPct =
    effectiveLimitCents > 0 ? Math.round((spentCents / effectiveLimitCents) * 1000) / 10 : 0;

  const dailyVelocity = fromCents(Math.round(spentCents / elapsedDays));
  const projectedSpend = roundMoney(dailyVelocity * totalDays);
  const isOverrun = spentCents > effectiveLimitCents;
  const isProjectedOverrun = projectedSpend > fromCents(effectiveLimitCents);
  const isWarning = !isOverrun && utilizationPct >= (budget.alertThreshold || 80);

  return {
    _id: budget._id,
    name: budget.name,
    categoryName: budget.categoryName,
    periodType: budget.periodType,
    amount: roundMoney(budget.amount),
    effectiveLimit: fromCents(effectiveLimitCents),
    rolloverEnabled: !!budget.rolloverEnabled,
    rolloverAmount: roundMoney(budget.rolloverAmount || 0),
    alertThreshold: budget.alertThreshold || 80,
    spent: fromCents(spentCents),
    prevSpent: roundMoney(prevPeriodSpent),
    remaining: fromCents(remainingCents),
    utilizationPct,
    dailyVelocity,
    projectedSpend,
    isOverrun,
    isProjectedOverrun,
    isWarning,
    status: isOverrun ? "exceeded" : isWarning ? "warning" : "on_track",
    periodStart: start.toISOString().slice(0, 10),
    periodEnd: end.toISOString().slice(0, 10),
  };
}

/**
 * Pure computation of Financial Health Score (0 - 100)
 */
export function computeFinancialHealthScore({
  savingsRatePct,
  budgetOverrunCount,
  totalBudgets,
  activeGoalsCount,
  avgGoalProgressPct,
  recurringToIncomePct,
}) {
  // 1. Savings Rate (40 pts): 20%+ savings rate = full 40 pts
  const savingsScore = Math.max(0, Math.min(40, Math.round((Math.max(0, savingsRatePct) / 25) * 40)));

  // 2. Budget Adherence (30 pts)
  let budgetScore = 20; // neutral if no budgets configured
  if (totalBudgets > 0) {
    const adherenceRatio = Math.max(0, (totalBudgets - budgetOverrunCount) / totalBudgets);
    budgetScore = Math.round(adherenceRatio * 30);
  }

  // 3. Goal Momentum (15 pts)
  const goalScore =
    activeGoalsCount > 0 ? Math.min(15, 5 + Math.round((avgGoalProgressPct / 100) * 10)) : 8;

  // 4. Fixed / Recurring Load (15 pts): <= 35% of income = full 15 pts
  let recurringScore = 10;
  if (recurringToIncomePct !== null) {
    if (recurringToIncomePct <= 35) recurringScore = 15;
    else if (recurringToIncomePct <= 55) recurringScore = 10;
    else if (recurringToIncomePct <= 75) recurringScore = 5;
    else recurringScore = 2;
  }

  const total = Math.max(0, Math.min(100, savingsScore + budgetScore + goalScore + recurringScore));
  return {
    score: total,
    grade: total >= 80 ? "Excellent" : total >= 60 ? "Good" : total >= 40 ? "Fair" : "Needs Attention",
    breakdown: {
      savingsScore,
      budgetScore,
      goalScore,
      recurringScore,
    },
  };
}

/**
 * Idempotently process due autoLog recurring payments for a user up to today.
 * Uses unique `recurringOccurrenceKey` to guarantee zero duplicates.
 */
export async function processDueRecurringPayments(userId, todayStr = getTodayIST()) {
  const todayEnd = new Date(`${todayStr}T23:59:59.999Z`);
  const dueItems = await RecurringPayment.find({
    userId,
    status: "active",
    autoLog: true,
    nextDueDate: { $lte: todayEnd },
  });

  let createdCount = 0;

  for (const item of dueItems) {
    let cursorDate = new Date(item.nextDueDate);
    let safety = 0;

    while (cursorDate <= todayEnd && safety < 12) {
      safety += 1;
      const dateStr = cursorDate.toISOString().slice(0, 10);
      const occurrenceKey = `${item._id.toString()}_${dateStr}`;

      try {
        await FinanceTransaction.create({
          userId,
          title: item.title,
          description: `Auto-logged recurring ${item.kind}`,
          amount: roundMoney(item.amount),
          type: item.type,
          categoryName: item.categoryName,
          subcategory: item.subcategory || "",
          date: new Date(`${dateStr}T12:00:00Z`),
          dateStr,
          paymentMethod: item.paymentMethod || "upi",
          accountId: item.accountId || null,
          merchant: item.merchant || "",
          status: "completed",
          isRecurring: true,
          recurringId: item._id,
          recurringOccurrenceKey: occurrenceKey,
        });

        if (item.accountId) {
          const delta = item.type === "income" ? roundMoney(item.amount) : -roundMoney(item.amount);
          await FinanceAccount.findOneAndUpdate(
            { _id: item.accountId, userId },
            { $inc: { balance: delta } }
          );
        }
        createdCount += 1;
      } catch (err) {
        // Ignore duplicate key error (E11000) — guarantees idempotency
        if (err.code !== 11000) {
          console.error("Recurring auto-log error:", err.message);
        }
      }

      item.lastProcessedDate = cursorDate;
      cursorDate = advanceDueDate(cursorDate, item.frequency);
    }

    item.nextDueDate = cursorDate;
    await item.save();
  }

  return createdCount;
}

/**
 * Full Financial Overview Dashboard aggregation for the authenticated user
 */
export async function buildFinancialOverview(userId, todayStr = getTodayIST()) {
  const [year, month] = todayStr.split("-").map(Number);
  const monthStart = new Date(Date.UTC(year, month - 1, 1, 0, 0, 0));
  const monthEnd = new Date(Date.UTC(year, month, 0, 23, 59, 59, 999));
  const prevMonthStart = new Date(Date.UTC(year, month - 2, 1, 0, 0, 0));
  const prevMonthEnd = new Date(Date.UTC(year, month - 1, 0, 23, 59, 59, 999));
  const sixMonthsStart = new Date(Date.UTC(year, month - 6, 1, 0, 0, 0));
  const next14Days = new Date(`${todayStr}T23:59:59.999Z`);
  next14Days.setUTCDate(next14Days.getUTCDate() + 14);

  const [accounts, monthlyTxns, budgets, upcomingRecurring, activeRecurring, goals, recentTxns] =
    await Promise.all([
      FinanceAccount.find({ userId, isArchived: { $ne: true } }).lean(),
      FinanceTransaction.find({
        userId,
        status: "completed",
        date: { $gte: sixMonthsStart, $lte: monthEnd },
      })
        .sort({ date: -1 })
        .lean(),
      FinanceBudget.find({ userId, isActive: true }).lean(),
      RecurringPayment.find({
        userId,
        status: "active",
        nextDueDate: { $lte: next14Days },
      })
        .sort({ nextDueDate: 1 })
        .limit(8)
        .lean(),
      RecurringPayment.find({ userId, status: "active", type: "expense" }).lean(),
      FinanceGoal.find({ userId }).lean(),
      FinanceTransaction.find({ userId }).sort({ date: -1, createdAt: -1 }).limit(6).lean(),
    ]);

  const totalBalanceCents = accounts.reduce((acc, a) => acc + toCents(a.balance), 0);

  let curIncomeCents = 0;
  let curExpenseCents = 0;
  let prevIncomeCents = 0;
  let prevExpenseCents = 0;

  const monthlyTrendMap = {};
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(Date.UTC(year, month - 1 - i, 1));
    const key = d.toISOString().slice(0, 7);
    const label = d.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });
    monthlyTrendMap[key] = { monthKey: key, label, income: 0, expense: 0, net: 0 };
  }

  for (const t of monthlyTxns) {
    const cents = toCents(t.amount);
    const dt = new Date(t.date);
    const key = dt.toISOString().slice(0, 7);

    if (monthlyTrendMap[key]) {
      if (t.type === "income") monthlyTrendMap[key].income += cents;
      else monthlyTrendMap[key].expense += cents;
    }

    if (dt >= monthStart && dt <= monthEnd) {
      if (t.type === "income") curIncomeCents += cents;
      else curExpenseCents += cents;
    } else if (dt >= prevMonthStart && dt <= prevMonthEnd) {
      if (t.type === "income") prevIncomeCents += cents;
      else prevExpenseCents += cents;
    }
  }

  const monthlyTrends = Object.values(monthlyTrendMap).map((m) => ({
    monthKey: m.monthKey,
    label: m.label,
    income: fromCents(m.income),
    expense: fromCents(m.expense),
    net: fromCents(m.income - m.expense),
  }));

  const netCashFlowCents = curIncomeCents - curExpenseCents;
  const savingsAmount = fromCents(Math.max(0, netCashFlowCents));
  const savingsRatePct =
    curIncomeCents > 0 ? Math.round((netCashFlowCents / curIncomeCents) * 1000) / 10 : 0;

  const pctChange = (cur, prev) => {
    if (prev <= 0) return cur > 0 ? 100 : 0;
    return Math.round(((cur - prev) / prev) * 1000) / 10;
  };

  // Evaluate active budgets
  const evaluatedBudgets = budgets.map((b) => {
    const { start, end, prevStart, prevEnd } = getBudgetPeriodBounds(b, todayStr);
    let spentCents = 0;
    let prevSpentCents = 0;

    for (const t of monthlyTxns) {
      if (t.type !== "expense") continue;
      if (b.categoryName !== "ALL" && t.categoryName.toLowerCase() !== b.categoryName.toLowerCase()) {
        continue;
      }
      const dt = new Date(t.date);
      if (dt >= start && dt <= end) spentCents += toCents(t.amount);
      else if (dt >= prevStart && dt <= prevEnd) prevSpentCents += toCents(t.amount);
    }

    return evaluateBudgetMetrics(b, fromCents(spentCents), fromCents(prevSpentCents), todayStr);
  });

  const totalBudgetLimitCents = evaluatedBudgets
    .filter((b) => b.periodType === "monthly")
    .reduce((acc, b) => acc + toCents(b.effectiveLimit), 0);
  const totalBudgetSpentCents = evaluatedBudgets
    .filter((b) => b.periodType === "monthly")
    .reduce((acc, b) => acc + toCents(b.spent), 0);
  const budgetUtilizationPct =
    totalBudgetLimitCents > 0
      ? Math.round((totalBudgetSpentCents / totalBudgetLimitCents) * 1000) / 10
      : 0;

  const activeGoals = goals.filter((g) => g.status !== "paused");
  const avgGoalProgressPct =
    activeGoals.length > 0
      ? Math.round(
          activeGoals.reduce(
            (sum, g) => sum + Math.min(100, (Number(g.currentAmount) / Math.max(1, Number(g.targetAmount))) * 100),
            0
          ) / activeGoals.length
        )
      : 0;

  const monthlyRecurringCents = activeRecurring.reduce(
    (sum, r) => sum + toCents(monthlyEquivalent(r.amount, r.frequency)),
    0
  );
  const recurringToIncomePct =
    curIncomeCents > 0 ? Math.round((monthlyRecurringCents / curIncomeCents) * 100) : null;

  const healthScore = computeFinancialHealthScore({
    savingsRatePct,
    budgetOverrunCount: evaluatedBudgets.filter((b) => b.isOverrun).length,
    totalBudgets: evaluatedBudgets.length,
    activeGoalsCount: activeGoals.length,
    avgGoalProgressPct,
    recurringToIncomePct,
  });

  return {
    kpis: {
      totalBalance: fromCents(totalBalanceCents),
      totalIncome: fromCents(curIncomeCents),
      totalExpenses: fromCents(curExpenseCents),
      netCashFlow: fromCents(netCashFlowCents),
      savingsAmount,
      savingsRatePct,
      budgetUtilizationPct,
      monthlyRecurringLoad: fromCents(monthlyRecurringCents),
      momChanges: {
        incomePct: pctChange(curIncomeCents, prevIncomeCents),
        expensePct: pctChange(curExpenseCents, prevExpenseCents),
        netPct: pctChange(netCashFlowCents, prevIncomeCents - prevExpenseCents),
      },
    },
    healthScore,
    monthlyTrends,
    budgets: evaluatedBudgets,
    upcomingRecurring: upcomingRecurring.map((r) => ({
      ...r,
      annualCost: annualizeAmount(r.amount, r.frequency),
    })),
    goalsProgress: activeGoals.slice(0, 4).map((g) => ({
      _id: g._id,
      title: g.title,
      category: g.category,
      currentAmount: roundMoney(g.currentAmount),
      targetAmount: roundMoney(g.targetAmount),
      completionPct: Math.min(
        100,
        Math.round((Number(g.currentAmount) / Math.max(1, Number(g.targetAmount))) * 1000) / 10
      ),
      targetDate: g.targetDate,
    })),
    recentTransactions: recentTxns,
    accountsCount: accounts.length,
  };
}

/**
 * Full 14-metric Financial Analytics Suite with date-range & category filtering
 */
export async function buildFinancialAnalytics(userId, { startDate, endDate, category = "ALL" } = {}) {
  const todayStr = getTodayIST();
  const [curY, curM] = todayStr.split("-").map(Number);

  const resolvedEnd = endDate
    ? new Date(`${endDate}T23:59:59.999Z`)
    : new Date(`${todayStr}T23:59:59.999Z`);
  const resolvedStart = startDate
    ? new Date(`${startDate}T00:00:00.000Z`)
    : new Date(Date.UTC(curY, curM - 6, 1, 0, 0, 0));

  const ninetyDaysAgo = new Date(resolvedEnd.getTime() - 90 * 86400000);
  const queryStart = resolvedStart < ninetyDaysAgo ? resolvedStart : ninetyDaysAgo;

  const baseFilter = {
    userId,
    status: "completed",
    date: { $gte: queryStart, $lte: resolvedEnd },
  };
  if (category && category !== "ALL") {
    baseFilter.categoryName = category;
  }

  const [allTxns, budgets, goals] = await Promise.all([
    FinanceTransaction.find(baseFilter).sort({ date: 1 }).lean(),
    FinanceBudget.find({ userId, isActive: true }).lean(),
    FinanceGoal.find({ userId }).lean(),
  ]);

  const rangeTxns = allTxns.filter(
    (t) => new Date(t.date) >= resolvedStart && new Date(t.date) <= resolvedEnd
  );

  // 1 & 2 & 7: Monthly Income vs Expense, Cash Flow, Savings Rate Trend
  const monthBuckets = {};
  for (const t of rangeTxns) {
    const dt = new Date(t.date);
    const key = dt.toISOString().slice(0, 7);
    if (!monthBuckets[key]) {
      monthBuckets[key] = {
        monthKey: key,
        label: dt.toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" }),
        incomeCents: 0,
        expenseCents: 0,
        recurringCents: 0,
        nonRecurringCents: 0,
      };
    }
    const cents = toCents(t.amount);
    if (t.type === "income") {
      monthBuckets[key].incomeCents += cents;
    } else {
      monthBuckets[key].expenseCents += cents;
      if (t.isRecurring) monthBuckets[key].recurringCents += cents;
      else monthBuckets[key].nonRecurringCents += cents;
    }
  }

  const monthlySeries = Object.values(monthBuckets)
    .sort((a, b) => a.monthKey.localeCompare(b.monthKey))
    .map((m) => {
      const netCents = m.incomeCents - m.expenseCents;
      const savingsRatePct =
        m.incomeCents > 0 ? Math.round((netCents / m.incomeCents) * 1000) / 10 : 0;
      return {
        monthKey: m.monthKey,
        label: m.label,
        income: fromCents(m.incomeCents),
        expense: fromCents(m.expenseCents),
        cashFlow: fromCents(netCents),
        savingsRatePct,
        recurringExpense: fromCents(m.recurringCents),
        nonRecurringExpense: fromCents(m.nonRecurringCents),
      };
    });

  // 3 & 10: Category-wise expense distribution & Highest spending categories
  const categoryMap = {};
  const merchantMap = {};
  const dailyMap = {};
  const weekdayMap = {
    Sun: 0,
    Mon: 0,
    Tue: 0,
    Wed: 0,
    Thu: 0,
    Fri: 0,
    Sat: 0,
  };
  const weekdayNames = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  let totalExpenseCents = 0;
  let totalIncomeCents = 0;
  let recurringExpenseCents = 0;
  let nonRecurringExpenseCents = 0;

  for (const t of rangeTxns) {
    const cents = toCents(t.amount);
    if (t.type === "income") {
      totalIncomeCents += cents;
      continue;
    }

    totalExpenseCents += cents;
    if (t.isRecurring) recurringExpenseCents += cents;
    else nonRecurringExpenseCents += cents;

    categoryMap[t.categoryName] = (categoryMap[t.categoryName] || 0) + cents;

    const merchantName = (t.merchant || t.title || "Unspecified").trim();
    if (!merchantMap[merchantName]) {
      merchantMap[merchantName] = { merchant: merchantName, totalCents: 0, count: 0 };
    }
    merchantMap[merchantName].totalCents += cents;
    merchantMap[merchantName].count += 1;

    const dKey = t.dateStr || new Date(t.date).toISOString().slice(0, 10);
    dailyMap[dKey] = (dailyMap[dKey] || 0) + cents;

    const wd = weekdayNames[new Date(`${dKey}T12:00:00Z`).getUTCDay()];
    weekdayMap[wd] = (weekdayMap[wd] || 0) + cents;
  }

  const categoryDistribution = Object.entries(categoryMap)
    .map(([name, cents]) => ({
      category: name,
      amount: fromCents(cents),
      sharePct: totalExpenseCents > 0 ? Math.round((cents / totalExpenseCents) * 1000) / 10 : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  // 4 & 5: Daily spending timeline + Weekly day-of-week pattern
  const dailySpending = Object.entries(dailyMap)
    .sort(([a], [b]) => a.localeCompare(b))
    .slice(-45)
    .map(([date, cents]) => ({
      date,
      label: date.slice(5),
      amount: fromCents(cents),
    }));

  const weeklyPattern = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((day) => ({
    day,
    amount: fromCents(weekdayMap[day] || 0),
  }));

  // 6: Month-over-month comparison (latest 2 months in series)
  const latestMonth = monthlySeries[monthlySeries.length - 1] || null;
  const previousMonth = monthlySeries[monthlySeries.length - 2] || null;
  const momComparison = {
    current: latestMonth,
    previous: previousMonth,
    expenseDelta: latestMonth && previousMonth ? roundMoney(latestMonth.expense - previousMonth.expense) : 0,
    incomeDelta: latestMonth && previousMonth ? roundMoney(latestMonth.income - previousMonth.income) : 0,
  };

  // 8: Budget performance
  const budgetPerformance = budgets.map((b) => {
    const { start, end, prevStart, prevEnd } = getBudgetPeriodBounds(b, todayStr);
    let spentCents = 0;
    let prevSpentCents = 0;
    for (const t of allTxns) {
      if (t.type !== "expense") continue;
      if (b.categoryName !== "ALL" && t.categoryName.toLowerCase() !== b.categoryName.toLowerCase()) {
        continue;
      }
      const dt = new Date(t.date);
      if (dt >= start && dt <= end) spentCents += toCents(t.amount);
      else if (dt >= prevStart && dt <= prevEnd) prevSpentCents += toCents(t.amount);
    }
    return evaluateBudgetMetrics(b, fromCents(spentCents), fromCents(prevSpentCents), todayStr);
  });

  // 11: Merchant-wise top spending
  const topMerchants = Object.values(merchantMap)
    .sort((a, b) => b.totalCents - a.totalCents)
    .slice(0, 8)
    .map((m) => ({
      merchant: m.merchant,
      amount: fromCents(m.totalCents),
      transactions: m.count,
    }));

  // 12: Financial goal progress
  const goalProgress = goals.map((g) => ({
    _id: g._id,
    title: g.title,
    category: g.category,
    currentAmount: roundMoney(g.currentAmount),
    targetAmount: roundMoney(g.targetAmount),
    completionPct: Math.min(
      100,
      Math.round((Number(g.currentAmount) / Math.max(1, Number(g.targetAmount))) * 1000) / 10
    ),
    status: g.status,
  }));

  // 13: Expense anomalies (transactions > 1.8x category 90-day average and >= 500)
  const catBaseline = {};
  for (const t of allTxns) {
    if (t.type !== "expense") continue;
    if (!catBaseline[t.categoryName]) catBaseline[t.categoryName] = [];
    catBaseline[t.categoryName].push(toCents(t.amount));
  }

  const anomalies = [];
  for (const t of rangeTxns) {
    if (t.type !== "expense") continue;
    const history = catBaseline[t.categoryName] || [];
    if (history.length < 3) continue;
    const avgCents = history.reduce((s, v) => s + v, 0) / history.length;
    const curCents = toCents(t.amount);
    if (curCents > avgCents * 1.8 && curCents - avgCents >= 50000) {
      anomalies.push({
        _id: t._id,
        title: t.title,
        categoryName: t.categoryName,
        amount: roundMoney(t.amount),
        categoryAverage: fromCents(avgCents),
        multiplier: Math.round((curCents / Math.max(1, avgCents)) * 10) / 10,
        dateStr: t.dateStr,
      });
    }
  }
  anomalies.sort((a, b) => b.multiplier - a.multiplier);

  // 14: Predicted next-month expenditure (weighted moving average over recent up to 3 months)
  const recentMonths = monthlySeries.slice(-3);
  let predictedNextMonthExpense = 0;
  if (recentMonths.length > 0) {
    const weights = recentMonths.map((_, idx) => idx + 1);
    const weightSum = weights.reduce((a, b) => a + b, 0);
    predictedNextMonthExpense = roundMoney(
      recentMonths.reduce((sum, m, idx) => sum + m.expense * weights[idx], 0) / weightSum
    );
  }

  return {
    summary: {
      totalIncome: fromCents(totalIncomeCents),
      totalExpenses: fromCents(totalExpenseCents),
      netSavings: fromCents(totalIncomeCents - totalExpenseCents),
      savingsRatePct:
        totalIncomeCents > 0
          ? Math.round(((totalIncomeCents - totalExpenseCents) / totalIncomeCents) * 1000) / 10
          : 0,
      predictedNextMonthExpense,
      transactionCount: rangeTxns.length,
    },
    monthlySeries,
    categoryDistribution,
    highestCategories: categoryDistribution.slice(0, 5),
    dailySpending,
    weeklyPattern,
    momComparison,
    budgetPerformance,
    recurringSplit: [
      { name: "Recurring", value: fromCents(recurringExpenseCents) },
      { name: "Non-Recurring", value: fromCents(nonRecurringExpenseCents) },
    ],
    topMerchants,
    goalProgress,
    anomalies: anomalies.slice(0, 8),
  };
}
