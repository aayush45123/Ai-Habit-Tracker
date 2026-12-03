import React, { useState, useEffect, useCallback } from "react";
import {
  Wallet,
  LayoutDashboard,
  ListOrdered,
  PiggyBank,
  BarChart3,
  Repeat,
  Target,
  Sparkles,
  Settings,
  Plus,
  X,
} from "lucide-react";
import api from "../../utils/api";
import { getTodayISO, getDaysAgoISO } from "./financeUtils";
import OverviewTab from "./tabs/OverviewTab";
import TransactionsTab from "./tabs/TransactionsTab";
import BudgetsTab from "./tabs/BudgetsTab";
import AnalyticsTab from "./tabs/AnalyticsTab";
import RecurringTab from "./tabs/RecurringTab";
import GoalsTab from "./tabs/GoalsTab";
import AIInsightsTab from "./tabs/AIInsightsTab";
import SettingsTab from "./tabs/SettingsTab";
import s from "./FinancePage.module.css";

const TABS = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "transactions", label: "Transactions", icon: ListOrdered },
  { id: "budgets", label: "Budgets", icon: PiggyBank },
  { id: "analytics", label: "Analytics", icon: BarChart3 },
  { id: "recurring", label: "Recurring", icon: Repeat },
  { id: "goals", label: "Goals", icon: Target },
  { id: "ai", label: "AI Insights", icon: Sparkles },
  { id: "settings", label: "Settings", icon: Settings },
];

const EMPTY_TXN = {
  title: "",
  description: "",
  amount: "",
  type: "expense",
  categoryName: "Food & Dining",
  subcategory: "",
  date: getTodayISO(),
  paymentMethod: "upi",
  accountId: "",
  merchant: "",
  tags: "",
  notes: "",
  status: "completed",
  receiptRef: "",
};

export default function FinancePage() {
  const [activeTab, setActiveTab] = useState("overview");
  const [overview, setOverview] = useState(null);
  const [categories, setCategories] = useState([]);
  const [accounts, setAccounts] = useState([]);
  const [currency, setCurrency] = useState("INR");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshKey, setRefreshKey] = useState(0);

  // Transaction Create/Edit Modal
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [txnForm, setTxnForm] = useState(EMPTY_TXN);
  const [savingTxn, setSavingTxn] = useState(false);

  const loadCoreData = useCallback(async () => {
    try {
      setError("");
      const [ovRes, catRes, accRes] = await Promise.all([
        api.get("/finance/overview"),
        api.get("/finance/categories"),
        api.get("/finance/accounts"),
      ]);
      setOverview(ovRes.data);
      setCurrency(ovRes.data.currency || "INR");
      setCategories(catRes.data.categories || []);
      setAccounts(accRes.data.accounts || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load financial workspace");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadCoreData();
  }, [loadCoreData, refreshKey]);

  const triggerRefresh = () => setRefreshKey((k) => k + 1);

  const openAddModal = (daysAgo = 0) => {
    const defaultAcc = accounts.find((a) => a.isDefault)?._id || accounts[0]?._id || "";
    setEditingId(null);
    setTxnForm({
      ...EMPTY_TXN,
      date: getDaysAgoISO(typeof daysAgo === "number" ? daysAgo : 0),
      accountId: defaultAcc,
    });
    setModalOpen(true);
  };

  const openEditModal = (txn) => {
    setEditingId(txn._id);
    setTxnForm({
      title: txn.title || "",
      description: txn.description || "",
      amount: String(txn.amount ?? ""),
      type: txn.type || "expense",
      categoryName: txn.categoryName || "Food & Dining",
      subcategory: txn.subcategory || "",
      date: txn.dateStr || getTodayISO(),
      paymentMethod: txn.paymentMethod || "upi",
      accountId: txn.accountId?._id || txn.accountId || "",
      merchant: txn.merchant || "",
      tags: Array.isArray(txn.tags) ? txn.tags.join(", ") : "",
      notes: txn.notes || "",
      status: txn.status || "completed",
      receiptRef: txn.receiptRef || "",
    });
    setModalOpen(true);
  };

  const handleSaveTransaction = async (e) => {
    e.preventDefault();
    try {
      setSavingTxn(true);
      setError("");
      const payload = {
        ...txnForm,
        amount: Number(txnForm.amount),
        accountId: txnForm.accountId || null,
        tags: txnForm.tags
          ? txnForm.tags.split(",").map((t) => t.trim()).filter(Boolean)
          : [],
      };

      if (editingId) {
        await api.put(`/finance/transactions/${editingId}`, payload);
      } else {
        await api.post("/finance/transactions", payload);
      }
      setModalOpen(false);
      triggerRefresh();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to save transaction");
    } finally {
      setSavingTxn(false);
    }
  };

  const filteredCategories = categories.filter((c) => c.type === txnForm.type);
  const selectedCategoryObj = filteredCategories.find((c) => c.name === txnForm.categoryName);

  return (
    <div className={s.root}>
      {/* Header */}
      <header className={s.header}>
        <div className={s.headerLeft}>
          <div className={s.headerIcon}>
            <Wallet size={26} strokeWidth={2.4} />
          </div>
          <div>
            <h1 className={s.title}>Financial Intelligence</h1>
            <p className={s.subtitle}>
              Cash flow, budgets, recurring bills, goals, and AI-backed spending analysis
            </p>
          </div>
        </div>
        <div className={s.headerActions}>
          <button type="button" className={s.btnSecondary} onClick={() => openAddModal(1)}>
            Log Past Day
          </button>
          <button type="button" className={s.btnPrimary} onClick={() => openAddModal(0)}>
            <Plus size={16} /> Add Transaction
          </button>
        </div>
      </header>

      {/* Navigation Tabs */}
      <nav className={s.tabBar} aria-label="Finance Sections">
        {TABS.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`${s.tabBtn} ${active ? s.tabActive : ""}`}
            >
              <Icon size={15} />
              <span>{t.label}</span>
            </button>
          );
        })}
      </nav>

      {error && (
        <div className={s.noticeError}>
          <span>{error}</span>
          <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => setError("")}>
            Dismiss
          </button>
        </div>
      )}

      {loading && !overview ? (
        <div className={s.emptyState}>Loading Financial Intelligence workspace...</div>
      ) : (
        <>
          {activeTab === "overview" && (
            <OverviewTab
              overview={overview}
              currency={currency}
              onNavigateTab={setActiveTab}
              onOpenAddModal={openAddModal}
            />
          )}
          {activeTab === "transactions" && (
            <TransactionsTab
              currency={currency}
              categories={categories}
              accounts={accounts}
              onOpenAddModal={openAddModal}
              onEditTransaction={openEditModal}
              onDataChanged={triggerRefresh}
              refreshKey={refreshKey}
            />
          )}
          {activeTab === "budgets" && (
            <BudgetsTab
              currency={currency}
              categories={categories}
              onDataChanged={triggerRefresh}
              refreshKey={refreshKey}
            />
          )}
          {activeTab === "analytics" && (
            <AnalyticsTab
              currency={currency}
              categories={categories}
              refreshKey={refreshKey}
            />
          )}
          {activeTab === "recurring" && (
            <RecurringTab
              currency={currency}
              categories={categories}
              accounts={accounts}
              onDataChanged={triggerRefresh}
              refreshKey={refreshKey}
            />
          )}
          {activeTab === "goals" && (
            <GoalsTab
              currency={currency}
              onDataChanged={triggerRefresh}
              refreshKey={refreshKey}
            />
          )}
          {activeTab === "ai" && <AIInsightsTab refreshKey={refreshKey} />}
          {activeTab === "settings" && (
            <SettingsTab
              currency={currency}
              accounts={accounts}
              categories={categories}
              onSettingsChanged={(c) => {
                setCurrency(c);
                triggerRefresh();
              }}
              onDataChanged={triggerRefresh}
            />
          )}
        </>
      )}

      {/* Transaction Modal */}
      {modalOpen && (
        <div className={s.modalOverlay} onClick={() => setModalOpen(false)}>
          <div className={s.modal} onClick={(e) => e.stopPropagation()}>
            <div className={s.modalHeader}>
              <h3>{editingId ? "Edit Transaction" : "Record Transaction"}</h3>
              <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => setModalOpen(false)}>
                <X size={15} />
              </button>
            </div>

            <form onSubmit={handleSaveTransaction} style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
              <div className={s.formGrid}>
                <div className={s.field}>
                  <label>Type</label>
                  <select
                    className={s.select}
                    value={txnForm.type}
                    onChange={(e) => {
                      const nextType = e.target.value;
                      const firstCat = categories.find((c) => c.type === nextType)?.name || (nextType === "income" ? "Salary" : "Food & Dining");
                      setTxnForm({ ...txnForm, type: nextType, categoryName: firstCat, subcategory: "" });
                    }}
                  >
                    <option value="expense">Expense</option>
                    <option value="income">Income</option>
                  </select>
                </div>

                <div className={s.field}>
                  <label>Amount ({currency})</label>
                  <input
                    type="number"
                    min="0.01"
                    step="0.01"
                    required
                    className={s.input}
                    value={txnForm.amount}
                    onChange={(e) => setTxnForm({ ...txnForm, amount: e.target.value })}
                  />
                </div>

                <div className={`${s.field} ${s.fullSpan}`}>
                  <label>Title</label>
                  <input
                    className={s.input}
                    required
                    placeholder="e.g. Grocery Run / Monthly Salary"
                    value={txnForm.title}
                    onChange={(e) => setTxnForm({ ...txnForm, title: e.target.value })}
                  />
                </div>

                <div className={s.field}>
                  <label>Category</label>
                  <select
                    className={s.select}
                    value={txnForm.categoryName}
                    onChange={(e) => setTxnForm({ ...txnForm, categoryName: e.target.value, subcategory: "" })}
                  >
                    {filteredCategories.map((c) => (
                      <option key={c._id} value={c.name}>
                        {c.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={s.field}>
                  <label>Subcategory</label>
                  <select
                    className={s.select}
                    value={txnForm.subcategory}
                    onChange={(e) => setTxnForm({ ...txnForm, subcategory: e.target.value })}
                  >
                    <option value="">None</option>
                    {(selectedCategoryObj?.subcategories || []).map((sub) => (
                      <option key={sub} value={sub}>
                        {sub}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={`${s.field} ${s.fullSpan}`}>
                  <label>
                    Date (supports any past day){" "}
                    {txnForm.date && txnForm.date < getTodayISO() && (
                      <span className={s.badge} style={{ marginLeft: 6 }}>
                        Past-Day Entry
                      </span>
                    )}
                  </label>
                  <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", marginBottom: "0.4rem" }}>
                    {[
                      { label: "Today", days: 0 },
                      { label: "Yesterday", days: 1 },
                      { label: "2 Days Ago", days: 2 },
                      { label: "7 Days Ago", days: 7 },
                    ].map((preset) => {
                      const targetDate = getDaysAgoISO(preset.days);
                      const active = txnForm.date === targetDate;
                      return (
                        <button
                          key={preset.label}
                          type="button"
                          onClick={() => setTxnForm({ ...txnForm, date: targetDate })}
                          className={active ? `${s.btnPrimary} ${s.btnSmall}` : `${s.btnSecondary} ${s.btnSmall}`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                  <input
                    type="date"
                    required
                    className={s.input}
                    value={txnForm.date}
                    onChange={(e) => setTxnForm({ ...txnForm, date: e.target.value })}
                  />
                </div>

                <div className={s.field}>
                  <label>Account / Wallet</label>
                  <select
                    className={s.select}
                    value={txnForm.accountId}
                    onChange={(e) => setTxnForm({ ...txnForm, accountId: e.target.value })}
                  >
                    <option value="">Unassigned</option>
                    {accounts.map((a) => (
                      <option key={a._id} value={a._id}>
                        {a.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className={s.field}>
                  <label>Payment Method</label>
                  <select
                    className={s.select}
                    value={txnForm.paymentMethod}
                    onChange={(e) => setTxnForm({ ...txnForm, paymentMethod: e.target.value })}
                  >
                    <option value="upi">UPI</option>
                    <option value="card">Card</option>
                    <option value="bank_transfer">Bank Transfer</option>
                    <option value="cash">Cash</option>
                    <option value="wallet">Digital Wallet</option>
                    <option value="other">Other</option>
                  </select>
                </div>

                <div className={s.field}>
                  <label>Status</label>
                  <select
                    className={s.select}
                    value={txnForm.status}
                    onChange={(e) => setTxnForm({ ...txnForm, status: e.target.value })}
                  >
                    <option value="completed">Completed</option>
                    <option value="pending">Pending</option>
                    <option value="cancelled">Cancelled</option>
                  </select>
                </div>

                <div className={s.field}>
                  <label>Merchant / Recipient</label>
                  <input
                    className={s.input}
                    placeholder="e.g. Amazon, Landlord"
                    value={txnForm.merchant}
                    onChange={(e) => setTxnForm({ ...txnForm, merchant: e.target.value })}
                  />
                </div>

                <div className={s.field}>
                  <label>Tags (comma-separated)</label>
                  <input
                    className={s.input}
                    placeholder="e.g. work, reimbursable"
                    value={txnForm.tags}
                    onChange={(e) => setTxnForm({ ...txnForm, tags: e.target.value })}
                  />
                </div>

                <div className={`${s.field} ${s.fullSpan}`}>
                  <label>Notes</label>
                  <textarea
                    rows={2}
                    className={s.textarea}
                    value={txnForm.notes}
                    onChange={(e) => setTxnForm({ ...txnForm, notes: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.6rem" }}>
                <button type="button" className={s.btnSecondary} onClick={() => setModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className={s.btnPrimary} disabled={savingTxn}>
                  {savingTxn ? "Saving..." : editingId ? "Update Transaction" : "Save Transaction"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
