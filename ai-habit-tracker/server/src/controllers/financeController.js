import crypto from "crypto";
import FinanceAccount from "../models/finance/FinanceAccount.js";
import FinanceCategory from "../models/finance/FinanceCategory.js";
import FinanceTransaction from "../models/finance/FinanceTransaction.js";
import FinanceBudget from "../models/finance/FinanceBudget.js";
import RecurringPayment from "../models/finance/RecurringPayment.js";
import FinanceGoal from "../models/finance/FinanceGoal.js";
import FinanceInsight from "../models/finance/FinanceInsight.js";
import FinanceSettings from "../models/finance/FinanceSettings.js";
import {
  ensureUserFinanceDefaults,
  ensureRecurringPartialIndex,
} from "../services/finance/financeSeed.service.js";
import {
  roundMoney,
  advanceDueDate,
  annualizeAmount,
  monthlyEquivalent,
  buildFinancialOverview,
  buildFinancialAnalytics,
  evaluateBudgetMetrics,
  getBudgetPeriodBounds,
  processDueRecurringPayments,
} from "../services/finance/financeAnalytics.service.js";
import {
  generateMonthlyFinancialReport,
  answerFinancialQuestion,
} from "../services/finance/financeAI.service.js";
import { deletePattern } from "../services/redis.service.js";
import { getTodayIST } from "../utils/getTodayIST.js";

function escapeRegex(str) {
  return String(str || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function invalidateFinanceCache(userId) {
  deletePattern(`finance:${userId}:*`).catch(() => {});
}

function getBalanceDelta(txn) {
  if (!txn || txn.status !== "completed" || !txn.accountId) return 0;
  const amt = roundMoney(txn.amount);
  return txn.type === "income" ? amt : -amt;
}

async function applyAccountDelta(userId, accountId, delta) {
  if (!accountId || !delta) return;
  await FinanceAccount.findOneAndUpdate(
    { _id: accountId, userId },
    { $inc: { balance: roundMoney(delta) } }
  );
}

function sanitizeCsvCell(val) {
  let s = String(val ?? "").replace(/"/g, '""');
  if (/^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  return `"${s}"`;
}

function computeImportHash(userId, row) {
  const payload = `${userId}|${row.date}|${roundMoney(row.amount)}|${row.type}|${row.title.toLowerCase().trim()}`;
  return crypto.createHash("sha256").update(payload).digest("hex");
}

// ─── OVERVIEW & WIDGET ────────────────────────────────────────────────────────

export const getOverview = async (req, res) => {
  try {
    const userId = req.user._id;
    await ensureUserFinanceDefaults(userId);
    await processDueRecurringPayments(userId);

    const [overview, settings] = await Promise.all([
      buildFinancialOverview(userId),
      FinanceSettings.findOne({ userId }).lean(),
    ]);

    return res.json({
      ...overview,
      currency: settings?.currency || "INR",
    });
  } catch (err) {
    console.error("Finance getOverview error:", err.message);
    return res.status(500).json({ message: "Failed to load financial overview" });
  }
};

export const getSummaryWidget = async (req, res) => {
  try {
    const userId = req.user._id;
    const [overview, settings] = await Promise.all([
      buildFinancialOverview(userId),
      FinanceSettings.findOne({ userId }).lean(),
    ]);

    return res.json({
      currency: settings?.currency || "INR",
      totalBalance: overview.kpis.totalBalance,
      totalIncome: overview.kpis.totalIncome,
      totalExpenses: overview.kpis.totalExpenses,
      savingsRatePct: overview.kpis.savingsRatePct,
      budgetUtilizationPct: overview.kpis.budgetUtilizationPct,
      healthScore: overview.healthScore,
      upcomingRecurringCount: overview.upcomingRecurring.length,
    });
  } catch (err) {
    console.error("Finance getSummaryWidget error:", err.message);
    return res.status(500).json({ message: "Failed to load finance widget" });
  }
};

// ─── TRANSACTIONS CRUD + BULK + CSV ───────────────────────────────────────────

export const listTransactions = async (req, res) => {
  try {
    const userId = req.user._id;
    const {
      page = 1,
      limit = 20,
      search = "",
      type = "all",
      category = "all",
      accountId = "all",
      paymentMethod = "all",
      status = "all",
      startDate = "",
      endDate = "",
      sortBy = "date",
      sortOrder = "desc",
    } = req.query;

    const filter = { userId };

    if (type !== "all" && ["income", "expense"].includes(type)) {
      filter.type = type;
    }
    if (category && category !== "all") {
      filter.categoryName = String(category);
    }
    if (accountId && accountId !== "all" && /^[a-fA-F0-9]{24}$/.test(accountId)) {
      filter.accountId = accountId;
    }
    if (paymentMethod && paymentMethod !== "all") {
      filter.paymentMethod = String(paymentMethod);
    }
    if (status !== "all" && ["completed", "pending", "cancelled"].includes(status)) {
      filter.status = status;
    }
    if (startDate || endDate) {
      filter.date = {};
      if (/^\d{4}-\d{2}-\d{2}$/.test(startDate)) {
        filter.date.$gte = new Date(`${startDate}T00:00:00.000Z`);
      }
      if (/^\d{4}-\d{2}-\d{2}$/.test(endDate)) {
        filter.date.$lte = new Date(`${endDate}T23:59:59.999Z`);
      }
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim().slice(0, 80)), "i");
      filter.$or = [
        { title: rx },
        { description: rx },
        { merchant: rx },
        { categoryName: rx },
        { subcategory: rx },
        { notes: rx },
        { tags: rx },
      ];
    }

    const pageNum = Math.max(1, parseInt(page, 10) || 1);
    const limitNum = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
    const allowedSort = ["date", "amount", "title", "categoryName", "createdAt"];
    const sortField = allowedSort.includes(sortBy) ? sortBy : "date";
    const sortDir = sortOrder === "asc" ? 1 : -1;

    const [items, total] = await Promise.all([
      FinanceTransaction.find(filter)
        .sort({ [sortField]: sortDir, createdAt: -1 })
        .skip((pageNum - 1) * limitNum)
        .limit(limitNum)
        .populate("accountId", "name type")
        .lean(),
      FinanceTransaction.countDocuments(filter),
    ]);

    return res.json({
      items,
      pagination: {
        page: pageNum,
        limit: limitNum,
        total,
        totalPages: Math.max(1, Math.ceil(total / limitNum)),
      },
    });
  } catch (err) {
    console.error("Finance listTransactions error:", err.message);
    return res.status(500).json({ message: "Failed to fetch transactions" });
  }
};

export const createTransaction = async (req, res) => {
  try {
    await ensureRecurringPartialIndex();
    const userId = req.user._id;
    const data = req.body;

    if (data.accountId) {
      const ownedAcc = await FinanceAccount.findOne({ _id: data.accountId, userId }).lean();
      if (!ownedAcc) {
        return res.status(404).json({ message: "Account not found" });
      }
    }

    const payload = {
      ...data,
      userId,
      amount: roundMoney(data.amount),
      date: new Date(`${data.date}T12:00:00Z`),
      dateStr: data.date,
    };

    let txn;
    try {
      txn = await FinanceTransaction.create(payload);
    } catch (createErr) {
      if (createErr.code === 11000 && !payload.recurringOccurrenceKey) {
        await ensureRecurringPartialIndex(true);
        txn = await FinanceTransaction.create(payload);
      } else {
        throw createErr;
      }
    }

    await applyAccountDelta(userId, txn.accountId, getBalanceDelta(txn));
    invalidateFinanceCache(userId);

    return res.status(201).json({ transaction: txn });
  } catch (err) {
    console.error("Finance createTransaction error:", err.message);
    if (err.name === "ValidationError") {
      return res.status(400).json({ message: err.message });
    }
    return res.status(500).json({ message: "Failed to create transaction" });
  }
};

export const updateTransaction = async (req, res) => {
  try {
    const userId = req.user._id;
    const existing = await FinanceTransaction.findOne({ _id: req.params.id, userId });
    if (!existing) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    if (req.body.accountId) {
      const ownedAcc = await FinanceAccount.findOne({ _id: req.body.accountId, userId }).lean();
      if (!ownedAcc) {
        return res.status(404).json({ message: "Account not found" });
      }
    }

    const oldDelta = getBalanceDelta(existing);
    const oldAccountId = existing.accountId;

    const updates = { ...req.body };
    if (updates.amount !== undefined) updates.amount = roundMoney(updates.amount);
    if (updates.date) {
      updates.dateStr = updates.date;
      updates.date = new Date(`${updates.date}T12:00:00Z`);
    }

    Object.assign(existing, updates);
    await existing.save();

    // Revert old balance effect and apply new balance effect
    if (oldDelta) await applyAccountDelta(userId, oldAccountId, -oldDelta);
    const newDelta = getBalanceDelta(existing);
    if (newDelta) await applyAccountDelta(userId, existing.accountId, newDelta);

    invalidateFinanceCache(userId);
    return res.json({ transaction: existing });
  } catch (err) {
    console.error("Finance updateTransaction error:", err.message);
    return res.status(500).json({ message: "Failed to update transaction" });
  }
};

export const deleteTransaction = async (req, res) => {
  try {
    const userId = req.user._id;
    const existing = await FinanceTransaction.findOneAndDelete({ _id: req.params.id, userId });
    if (!existing) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    const oldDelta = getBalanceDelta(existing);
    if (oldDelta) await applyAccountDelta(userId, existing.accountId, -oldDelta);

    invalidateFinanceCache(userId);
    return res.json({ message: "Transaction deleted" });
  } catch (err) {
    console.error("Finance deleteTransaction error:", err.message);
    return res.status(500).json({ message: "Failed to delete transaction" });
  }
};

export const duplicateTransaction = async (req, res) => {
  try {
    const userId = req.user._id;
    const source = await FinanceTransaction.findOne({ _id: req.params.id, userId }).lean();
    if (!source) {
      return res.status(404).json({ message: "Transaction not found" });
    }

    const todayStr = getTodayIST();
    const copy = await FinanceTransaction.create({
      userId,
      title: `${source.title} (Copy)`.slice(0, 120),
      description: source.description,
      amount: roundMoney(source.amount),
      type: source.type,
      categoryId: source.categoryId,
      categoryName: source.categoryName,
      subcategory: source.subcategory,
      date: new Date(`${todayStr}T12:00:00Z`),
      dateStr: todayStr,
      paymentMethod: source.paymentMethod,
      accountId: source.accountId,
      merchant: source.merchant,
      tags: source.tags,
      notes: source.notes,
      status: source.status,
      isRecurring: false,
    });

    await applyAccountDelta(userId, copy.accountId, getBalanceDelta(copy));
    invalidateFinanceCache(userId);
    return res.status(201).json({ transaction: copy });
  } catch (err) {
    console.error("Finance duplicateTransaction error:", err.message);
    return res.status(500).json({ message: "Failed to duplicate transaction" });
  }
};

export const bulkTransactions = async (req, res) => {
  try {
    const userId = req.user._id;
    const { ids, action } = req.body;

    const docs = await FinanceTransaction.find({ _id: { $in: ids }, userId });
    if (docs.length === 0) {
      return res.status(404).json({ message: "No matching transactions found" });
    }

    if (action === "delete") {
      for (const doc of docs) {
        const oldDelta = getBalanceDelta(doc);
        if (oldDelta) await applyAccountDelta(userId, doc.accountId, -oldDelta);
      }
      await FinanceTransaction.deleteMany({ _id: { $in: docs.map((d) => d._id) }, userId });
    } else {
      const nextStatus = action.replace("mark_", "");
      for (const doc of docs) {
        const oldDelta = getBalanceDelta(doc);
        doc.status = nextStatus;
        await doc.save();
        const newDelta = getBalanceDelta(doc);
        if (oldDelta !== newDelta) {
          await applyAccountDelta(userId, doc.accountId, newDelta - oldDelta);
        }
      }
    }

    invalidateFinanceCache(userId);
    return res.json({ message: `Bulk action '${action}' applied to ${docs.length} transactions` });
  } catch (err) {
    console.error("Finance bulkTransactions error:", err.message);
    return res.status(500).json({ message: "Failed to run bulk operation" });
  }
};

export const exportTransactionsCsv = async (req, res) => {
  try {
    const userId = req.user._id;
    const txns = await FinanceTransaction.find({ userId }).sort({ date: -1 }).limit(5000).lean();

    const headers = [
      "Date",
      "Title",
      "Type",
      "Amount",
      "Category",
      "Subcategory",
      "Merchant",
      "PaymentMethod",
      "Status",
      "Notes",
    ];
    const lines = [headers.join(",")];
    for (const t of txns) {
      lines.push(
        [
          sanitizeCsvCell(t.dateStr),
          sanitizeCsvCell(t.title),
          sanitizeCsvCell(t.type),
          sanitizeCsvCell(t.amount),
          sanitizeCsvCell(t.categoryName),
          sanitizeCsvCell(t.subcategory),
          sanitizeCsvCell(t.merchant),
          sanitizeCsvCell(t.paymentMethod),
          sanitizeCsvCell(t.status),
          sanitizeCsvCell(t.notes),
        ].join(",")
      );
    }

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="finance-transactions-${getTodayIST()}.csv"`);
    return res.send(lines.join("\n"));
  } catch (err) {
    console.error("Finance exportTransactionsCsv error:", err.message);
    return res.status(500).json({ message: "Failed to export CSV" });
  }
};

export const importTransactionsCsv = async (req, res) => {
  try {
    const userId = req.user._id;
    const { rows, accountId, skipDuplicates } = req.body;

    if (accountId) {
      const ownedAcc = await FinanceAccount.findOne({ _id: accountId, userId }).lean();
      if (!ownedAcc) return res.status(404).json({ message: "Account not found" });
    }

    const hashes = rows.map((r) => computeImportHash(userId, r));
    const existingHashes = skipDuplicates
      ? new Set(
          (
            await FinanceTransaction.find({ userId, importHash: { $in: hashes } })
              .select("importHash")
              .lean()
          ).map((d) => d.importHash)
        )
      : new Set();

    const toInsert = [];
    let skipped = 0;

    rows.forEach((r, idx) => {
      const hash = hashes[idx];
      if (skipDuplicates && existingHashes.has(hash)) {
        skipped += 1;
        return;
      }
      existingHashes.add(hash);
      toInsert.push({
        userId,
        title: r.title,
        amount: roundMoney(r.amount),
        type: r.type,
        categoryName: r.categoryName,
        subcategory: r.subcategory || "",
        date: new Date(`${r.date}T12:00:00Z`),
        dateStr: r.date,
        paymentMethod: r.paymentMethod || "other",
        accountId: accountId || null,
        merchant: r.merchant || "",
        notes: r.notes || "",
        status: "completed",
        importHash: hash,
      });
    });

    if (toInsert.length > 0) {
      await FinanceTransaction.insertMany(toInsert);
      if (accountId) {
        const netDelta = toInsert.reduce(
          (sum, t) => sum + (t.type === "income" ? t.amount : -t.amount),
          0
        );
        await applyAccountDelta(userId, accountId, netDelta);
      }
    }

    invalidateFinanceCache(userId);
    return res.status(201).json({
      imported: toInsert.length,
      skipped,
      message: `Imported ${toInsert.length} transactions${skipped ? ` (${skipped} duplicates skipped)` : ""}`,
    });
  } catch (err) {
    console.error("Finance importTransactionsCsv error:", err.message);
    return res.status(500).json({ message: "Failed to import CSV transactions" });
  }
};

// ─── CATEGORIES ───────────────────────────────────────────────────────────────

export const listCategories = async (req, res) => {
  try {
    const userId = req.user._id;
    await ensureUserFinanceDefaults(userId);
    const categories = await FinanceCategory.find({ userId }).sort({ type: 1, name: 1 }).lean();
    return res.json({ categories });
  } catch (err) {
    console.error("Finance listCategories error:", err.message);
    return res.status(500).json({ message: "Failed to fetch categories" });
  }
};

export const createCategory = async (req, res) => {
  try {
    const userId = req.user._id;
    const category = await FinanceCategory.create({ ...req.body, userId, isSystem: false });
    invalidateFinanceCache(userId);
    return res.status(201).json({ category });
  } catch (err) {
    if (err.code === 11000) {
      return res.status(409).json({ message: "Category already exists for this type" });
    }
    console.error("Finance createCategory error:", err.message);
    return res.status(500).json({ message: "Failed to create category" });
  }
};

export const updateCategory = async (req, res) => {
  try {
    const userId = req.user._id;
    const category = await FinanceCategory.findOneAndUpdate(
      { _id: req.params.id, userId },
      { $set: req.body },
      { new: true, runValidators: true }
    );
    if (!category) return res.status(404).json({ message: "Category not found" });
    invalidateFinanceCache(userId);
    return res.json({ category });
  } catch (err) {
    console.error("Finance updateCategory error:", err.message);
    return res.status(500).json({ message: "Failed to update category" });
  }
};

export const deleteCategory = async (req, res) => {
  try {
    const userId = req.user._id;
    const deleted = await FinanceCategory.findOneAndDelete({ _id: req.params.id, userId });
    if (!deleted) return res.status(404).json({ message: "Category not found" });
    invalidateFinanceCache(userId);
    return res.json({ message: "Category deleted" });
  } catch (err) {
    console.error("Finance deleteCategory error:", err.message);
    return res.status(500).json({ message: "Failed to delete category" });
  }
};

// ─── ACCOUNTS / WALLETS ───────────────────────────────────────────────────────

export const listAccounts = async (req, res) => {
  try {
    const userId = req.user._id;
    await ensureUserFinanceDefaults(userId);
    const accounts = await FinanceAccount.find({ userId, isArchived: { $ne: true } })
      .sort({ isDefault: -1, createdAt: 1 })
      .lean();
    return res.json({ accounts });
  } catch (err) {
    console.error("Finance listAccounts error:", err.message);
    return res.status(500).json({ message: "Failed to fetch accounts" });
  }
};

export const createAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    if (req.body.isDefault) {
      await FinanceAccount.updateMany({ userId }, { isDefault: false });
    }
    const account = await FinanceAccount.create({
      ...req.body,
      balance: roundMoney(req.body.balance),
      userId,
    });
    invalidateFinanceCache(userId);
    return res.status(201).json({ account });
  } catch (err) {
    console.error("Finance createAccount error:", err.message);
    return res.status(500).json({ message: "Failed to create account" });
  }
};

export const updateAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    if (req.body.isDefault) {
      await FinanceAccount.updateMany({ userId }, { isDefault: false });
    }
    const updates = { ...req.body };
    if (updates.balance !== undefined) updates.balance = roundMoney(updates.balance);
    const account = await FinanceAccount.findOneAndUpdate(
      { _id: req.params.id, userId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!account) return res.status(404).json({ message: "Account not found" });
    invalidateFinanceCache(userId);
    return res.json({ account });
  } catch (err) {
    console.error("Finance updateAccount error:", err.message);
    return res.status(500).json({ message: "Failed to update account" });
  }
};

export const deleteAccount = async (req, res) => {
  try {
    const userId = req.user._id;
    const acc = await FinanceAccount.findOneAndUpdate(
      { _id: req.params.id, userId },
      { isArchived: true },
      { new: true }
    );
    if (!acc) return res.status(404).json({ message: "Account not found" });
    invalidateFinanceCache(userId);
    return res.json({ message: "Account archived" });
  } catch (err) {
    console.error("Finance deleteAccount error:", err.message);
    return res.status(500).json({ message: "Failed to archive account" });
  }
};

// ─── BUDGETS ──────────────────────────────────────────────────────────────────

export const listBudgets = async (req, res) => {
  try {
    const userId = req.user._id;
    const todayStr = getTodayIST();
    const budgets = await FinanceBudget.find({ userId }).sort({ createdAt: -1 }).lean();

    const txns = await FinanceTransaction.find({
      userId,
      type: "expense",
      status: "completed",
    })
      .select("amount categoryName date")
      .lean();

    const evaluated = budgets.map((b) => {
      const { start, end, prevStart, prevEnd } = getBudgetPeriodBounds(b, todayStr);
      let spent = 0;
      let prevSpent = 0;
      for (const t of txns) {
        if (b.categoryName !== "ALL" && t.categoryName.toLowerCase() !== b.categoryName.toLowerCase()) {
          continue;
        }
        const dt = new Date(t.date);
        if (dt >= start && dt <= end) spent += t.amount;
        else if (dt >= prevStart && dt <= prevEnd) prevSpent += t.amount;
      }
      return {
        ...evaluateBudgetMetrics(b, spent, prevSpent, todayStr),
        isActive: b.isActive,
      };
    });

    return res.json({ budgets: evaluated });
  } catch (err) {
    console.error("Finance listBudgets error:", err.message);
    return res.status(500).json({ message: "Failed to fetch budgets" });
  }
};

export const createBudget = async (req, res) => {
  try {
    const userId = req.user._id;
    const payload = {
      ...req.body,
      userId,
      amount: roundMoney(req.body.amount),
      rolloverAmount: roundMoney(req.body.rolloverAmount || 0),
      startDate: req.body.startDate ? new Date(`${req.body.startDate}T00:00:00Z`) : null,
      endDate: req.body.endDate ? new Date(`${req.body.endDate}T23:59:59Z`) : null,
    };
    const budget = await FinanceBudget.create(payload);
    invalidateFinanceCache(userId);
    return res.status(201).json({ budget });
  } catch (err) {
    console.error("Finance createBudget error:", err.message);
    return res.status(500).json({ message: "Failed to create budget" });
  }
};

export const updateBudget = async (req, res) => {
  try {
    const userId = req.user._id;
    const updates = { ...req.body };
    if (updates.amount !== undefined) updates.amount = roundMoney(updates.amount);
    if (updates.rolloverAmount !== undefined) updates.rolloverAmount = roundMoney(updates.rolloverAmount);
    if (updates.startDate) updates.startDate = new Date(`${updates.startDate}T00:00:00Z`);
    if (updates.endDate) updates.endDate = new Date(`${updates.endDate}T23:59:59Z`);

    const budget = await FinanceBudget.findOneAndUpdate(
      { _id: req.params.id, userId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!budget) return res.status(404).json({ message: "Budget not found" });
    invalidateFinanceCache(userId);
    return res.json({ budget });
  } catch (err) {
    console.error("Finance updateBudget error:", err.message);
    return res.status(500).json({ message: "Failed to update budget" });
  }
};

export const deleteBudget = async (req, res) => {
  try {
    const userId = req.user._id;
    const deleted = await FinanceBudget.findOneAndDelete({ _id: req.params.id, userId });
    if (!deleted) return res.status(404).json({ message: "Budget not found" });
    invalidateFinanceCache(userId);
    return res.json({ message: "Budget deleted" });
  } catch (err) {
    console.error("Finance deleteBudget error:", err.message);
    return res.status(500).json({ message: "Failed to delete budget" });
  }
};

// ─── RECURRING PAYMENTS ───────────────────────────────────────────────────────

export const listRecurring = async (req, res) => {
  try {
    const userId = req.user._id;
    await processDueRecurringPayments(userId);
    const items = await RecurringPayment.find({ userId }).sort({ nextDueDate: 1 }).lean();

    const enriched = items.map((r) => ({
      ...r,
      annualCost: annualizeAmount(r.amount, r.frequency),
      monthlyEquivalent: monthlyEquivalent(r.amount, r.frequency),
    }));

    const activeExpenses = enriched.filter((r) => r.status === "active" && r.type === "expense");
    const totalMonthlyRecurring = roundMoney(
      activeExpenses.reduce((sum, r) => sum + r.monthlyEquivalent, 0)
    );
    const totalAnnualRecurring = roundMoney(
      activeExpenses.reduce((sum, r) => sum + r.annualCost, 0)
    );

    return res.json({
      items: enriched,
      summary: {
        activeCount: activeExpenses.length,
        totalMonthlyRecurring,
        totalAnnualRecurring,
      },
    });
  } catch (err) {
    console.error("Finance listRecurring error:", err.message);
    return res.status(500).json({ message: "Failed to fetch recurring payments" });
  }
};

export const createRecurring = async (req, res) => {
  try {
    const userId = req.user._id;
    const item = await RecurringPayment.create({
      ...req.body,
      userId,
      amount: roundMoney(req.body.amount),
      nextDueDate: new Date(`${req.body.nextDueDate}T12:00:00Z`),
    });
    invalidateFinanceCache(userId);
    return res.status(201).json({ item });
  } catch (err) {
    console.error("Finance createRecurring error:", err.message);
    return res.status(500).json({ message: "Failed to create recurring payment" });
  }
};

export const updateRecurring = async (req, res) => {
  try {
    const userId = req.user._id;
    const updates = { ...req.body };
    if (updates.amount !== undefined) updates.amount = roundMoney(updates.amount);
    if (updates.nextDueDate) updates.nextDueDate = new Date(`${updates.nextDueDate}T12:00:00Z`);

    const item = await RecurringPayment.findOneAndUpdate(
      { _id: req.params.id, userId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!item) return res.status(404).json({ message: "Recurring item not found" });
    invalidateFinanceCache(userId);
    return res.json({ item });
  } catch (err) {
    console.error("Finance updateRecurring error:", err.message);
    return res.status(500).json({ message: "Failed to update recurring item" });
  }
};

export const deleteRecurring = async (req, res) => {
  try {
    const userId = req.user._id;
    const deleted = await RecurringPayment.findOneAndDelete({ _id: req.params.id, userId });
    if (!deleted) return res.status(404).json({ message: "Recurring item not found" });
    invalidateFinanceCache(userId);
    return res.json({ message: "Recurring item deleted" });
  } catch (err) {
    console.error("Finance deleteRecurring error:", err.message);
    return res.status(500).json({ message: "Failed to delete recurring item" });
  }
};

export const logRecurringPaymentNow = async (req, res) => {
  try {
    const userId = req.user._id;
    const item = await RecurringPayment.findOne({ _id: req.params.id, userId });
    if (!item) return res.status(404).json({ message: "Recurring item not found" });

    const dueStr = new Date(item.nextDueDate).toISOString().slice(0, 10);
    const occurrenceKey = `${item._id.toString()}_${dueStr}`;

    let txn;
    try {
      txn = await FinanceTransaction.create({
        userId,
        title: item.title,
        description: `Logged recurring ${item.kind}`,
        amount: roundMoney(item.amount),
        type: item.type,
        categoryName: item.categoryName,
        subcategory: item.subcategory || "",
        date: new Date(`${dueStr}T12:00:00Z`),
        dateStr: dueStr,
        paymentMethod: item.paymentMethod,
        accountId: item.accountId,
        merchant: item.merchant,
        status: "completed",
        isRecurring: true,
        recurringId: item._id,
        recurringOccurrenceKey: occurrenceKey,
      });
      await applyAccountDelta(userId, txn.accountId, getBalanceDelta(txn));
    } catch (err) {
      if (err.code === 11000) {
        return res.status(409).json({ message: `Payment for ${dueStr} was already logged.` });
      }
      throw err;
    }

    item.lastProcessedDate = item.nextDueDate;
    item.nextDueDate = advanceDueDate(item.nextDueDate, item.frequency);
    await item.save();

    invalidateFinanceCache(userId);
    return res.status(201).json({ transaction: txn, item });
  } catch (err) {
    console.error("Finance logRecurringPaymentNow error:", err.message);
    return res.status(500).json({ message: "Failed to log recurring payment" });
  }
};

// ─── FINANCIAL GOALS ──────────────────────────────────────────────────────────

export const listGoals = async (req, res) => {
  try {
    const userId = req.user._id;
    const goals = await FinanceGoal.find({ userId }).sort({ createdAt: -1 }).lean();
    const enriched = goals.map((g) => ({
      ...g,
      completionPct: Math.min(
        100,
        Math.round((Number(g.currentAmount) / Math.max(1, Number(g.targetAmount))) * 1000) / 10
      ),
      remainingAmount: roundMoney(Math.max(0, Number(g.targetAmount) - Number(g.currentAmount))),
    }));
    return res.json({ goals: enriched });
  } catch (err) {
    console.error("Finance listGoals error:", err.message);
    return res.status(500).json({ message: "Failed to fetch financial goals" });
  }
};

export const createGoal = async (req, res) => {
  try {
    const userId = req.user._id;
    const goal = await FinanceGoal.create({
      ...req.body,
      userId,
      targetAmount: roundMoney(req.body.targetAmount),
      currentAmount: roundMoney(req.body.currentAmount || 0),
      monthlyContribution: roundMoney(req.body.monthlyContribution || 0),
      targetDate: new Date(`${req.body.targetDate}T12:00:00Z`),
      status: (req.body.currentAmount || 0) >= req.body.targetAmount ? "completed" : "active",
    });
    invalidateFinanceCache(userId);
    return res.status(201).json({ goal });
  } catch (err) {
    console.error("Finance createGoal error:", err.message);
    return res.status(500).json({ message: "Failed to create goal" });
  }
};

export const updateGoal = async (req, res) => {
  try {
    const userId = req.user._id;
    const updates = { ...req.body };
    if (updates.targetAmount !== undefined) updates.targetAmount = roundMoney(updates.targetAmount);
    if (updates.currentAmount !== undefined) updates.currentAmount = roundMoney(updates.currentAmount);
    if (updates.monthlyContribution !== undefined) {
      updates.monthlyContribution = roundMoney(updates.monthlyContribution);
    }
    if (updates.targetDate) updates.targetDate = new Date(`${updates.targetDate}T12:00:00Z`);

    const goal = await FinanceGoal.findOneAndUpdate(
      { _id: req.params.id, userId },
      { $set: updates },
      { new: true, runValidators: true }
    );
    if (!goal) return res.status(404).json({ message: "Goal not found" });
    invalidateFinanceCache(userId);
    return res.json({ goal });
  } catch (err) {
    console.error("Finance updateGoal error:", err.message);
    return res.status(500).json({ message: "Failed to update goal" });
  }
};

export const contributeGoal = async (req, res) => {
  try {
    const userId = req.user._id;
    const goal = await FinanceGoal.findOne({ _id: req.params.id, userId });
    if (!goal) return res.status(404).json({ message: "Goal not found" });

    const amount = roundMoney(req.body.amount);
    goal.currentAmount = roundMoney(goal.currentAmount + amount);
    goal.contributions.push({
      amount,
      date: req.body.date ? new Date(`${req.body.date}T12:00:00Z`) : new Date(),
      note: req.body.note || "",
    });
    if (goal.currentAmount >= goal.targetAmount) {
      goal.status = "completed";
    }
    await goal.save();

    invalidateFinanceCache(userId);
    return res.json({ goal });
  } catch (err) {
    console.error("Finance contributeGoal error:", err.message);
    return res.status(500).json({ message: "Failed to add contribution" });
  }
};

export const deleteGoal = async (req, res) => {
  try {
    const userId = req.user._id;
    const deleted = await FinanceGoal.findOneAndDelete({ _id: req.params.id, userId });
    if (!deleted) return res.status(404).json({ message: "Goal not found" });
    invalidateFinanceCache(userId);
    return res.json({ message: "Goal deleted" });
  } catch (err) {
    console.error("Finance deleteGoal error:", err.message);
    return res.status(500).json({ message: "Failed to delete goal" });
  }
};

// ─── ANALYTICS ────────────────────────────────────────────────────────────────

export const getAnalytics = async (req, res) => {
  try {
    const userId = req.user._id;
    const { startDate, endDate, category } = req.query;
    const data = await buildFinancialAnalytics(userId, { startDate, endDate, category });
    return res.json(data);
  } catch (err) {
    console.error("Finance getAnalytics error:", err.message);
    return res.status(500).json({ message: "Failed to compute financial analytics" });
  }
};

// ─── AI FINANCIAL INTELLIGENCE ────────────────────────────────────────────────

export const getAIInsightsHistory = async (req, res) => {
  try {
    const userId = req.user._id;
    const [latestReport, qaHistory] = await Promise.all([
      FinanceInsight.findOne({ userId, kind: "monthly_report" }).sort({ createdAt: -1 }).lean(),
      FinanceInsight.find({ userId, kind: "qa" }).sort({ createdAt: -1 }).limit(20).lean(),
    ]);
    return res.json({
      latestReport: latestReport?.reportData || null,
      reportUpdatedAt: latestReport?.createdAt || null,
      qaHistory: qaHistory.reverse(),
    });
  } catch (err) {
    console.error("Finance getAIInsightsHistory error:", err.message);
    return res.status(500).json({ message: "Failed to fetch AI financial insights" });
  }
};

export const generateAIReport = async (req, res) => {
  try {
    const result = await generateMonthlyFinancialReport(req.user._id);
    return res.json(result);
  } catch (err) {
    console.error("Finance generateAIReport error:", err.message);
    return res.status(500).json({ message: "Failed to generate financial report" });
  }
};

export const askAIQuestion = async (req, res) => {
  try {
    const record = await answerFinancialQuestion(req.user._id, req.body.question);
    return res.json({ item: record });
  } catch (err) {
    console.error("Finance askAIQuestion error:", err.message);
    return res.status(500).json({ message: "Failed to answer financial question" });
  }
};

// ─── SETTINGS ─────────────────────────────────────────────────────────────────

export const getSettings = async (req, res) => {
  try {
    const userId = req.user._id;
    await ensureUserFinanceDefaults(userId);
    const settings = await FinanceSettings.findOne({ userId }).lean();
    return res.json({ settings });
  } catch (err) {
    console.error("Finance getSettings error:", err.message);
    return res.status(500).json({ message: "Failed to load finance settings" });
  }
};

export const updateSettings = async (req, res) => {
  try {
    const userId = req.user._id;
    const settings = await FinanceSettings.findOneAndUpdate(
      { userId },
      { $set: req.body },
      { new: true, upsert: true, runValidators: true }
    );
    invalidateFinanceCache(userId);
    return res.json({ settings });
  } catch (err) {
    console.error("Finance updateSettings error:", err.message);
    return res.status(500).json({ message: "Failed to update finance settings" });
  }
};
