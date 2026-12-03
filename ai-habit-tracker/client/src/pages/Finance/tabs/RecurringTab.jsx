import React, { useState, useEffect, useCallback } from "react";
import { Plus, Pause, Play, XCircle, CheckCircle2, Trash2 } from "lucide-react";
import api from "../../../utils/api";
import { formatCurrency, formatShortDate, getTodayISO } from "../financeUtils";
import s from "../FinancePage.module.css";

export default function RecurringTab({ currency, categories, accounts, onDataChanged, refreshKey }) {
  const [items, setItems] = useState([]);
  const [summary, setSummary] = useState({ activeCount: 0, totalMonthlyRecurring: 0, totalAnnualRecurring: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    title: "",
    merchant: "",
    amount: "",
    type: "expense",
    categoryName: "Utilities",
    accountId: "",
    paymentMethod: "upi",
    kind: "subscription",
    frequency: "monthly",
    nextDueDate: getTodayISO(),
    autoLog: false,
    notes: "",
  });

  const fetchRecurring = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/finance/recurring");
      setItems(res.data.items || []);
      setSummary(res.data.summary || { activeCount: 0, totalMonthlyRecurring: 0, totalAnnualRecurring: 0 });
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load recurring payments");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRecurring();
  }, [fetchRecurring, refreshKey]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setError("");
      await api.post("/finance/recurring", {
        ...form,
        amount: Number(form.amount),
        accountId: form.accountId || null,
      });
      setShowForm(false);
      setForm({
        title: "",
        merchant: "",
        amount: "",
        type: "expense",
        categoryName: "Utilities",
        accountId: "",
        paymentMethod: "upi",
        kind: "subscription",
        frequency: "monthly",
        nextDueDate: getTodayISO(),
        autoLog: false,
        notes: "",
      });
      fetchRecurring();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to add recurring item");
    }
  };

  const handleStatusChange = async (id, status) => {
    try {
      await api.put(`/finance/recurring/${id}`, { status });
      fetchRecurring();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Status update failed");
    }
  };

  const handleLogNow = async (id) => {
    try {
      await api.post(`/finance/recurring/${id}/log-now`);
      setNotice("Payment logged as completed transaction and next due date advanced.");
      fetchRecurring();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to log payment");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Remove this recurring payment tracker?")) return;
    try {
      await api.delete(`/finance/recurring/${id}`);
      fetchRecurring();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Delete failed");
    }
  };

  const uniqueCategories = Array.from(new Set(categories.map((c) => c.name)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      <div className={s.kpiGrid}>
        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>Active Subscriptions & Bills</div>
          <div className={s.kpiValue}>{summary.activeCount}</div>
        </div>
        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>Est. Monthly Recurring</div>
          <div className={s.kpiValue}>{formatCurrency(summary.totalMonthlyRecurring, currency)}</div>
        </div>
        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>Est. Annual Recurring</div>
          <div className={s.kpiValue}>{formatCurrency(summary.totalAnnualRecurring, currency)}</div>
        </div>
      </div>

      <div className={s.panel}>
        <div className={s.panelHeader}>
          <h3 className={s.panelTitle}>Recurring Payments & Subscriptions</h3>
          <button type="button" className={`${s.btnPrimary} ${s.btnSmall}`} onClick={() => setShowForm((v) => !v)}>
            <Plus size={14} /> {showForm ? "Close Form" : "Add Recurring"}
          </button>
        </div>

        {error && <div className={s.noticeError}>{error}</div>}
        {notice && <div className={s.noticeInfo}>{notice}</div>}

        {showForm && (
          <form onSubmit={handleCreate} style={{ border: "2px solid #000", padding: "1rem", background: "#fafafa" }}>
            <div className={s.formGrid}>
              <div className={s.field}>
                <label>Title</label>
                <input
                  className={s.input}
                  required
                  placeholder="e.g. Apartment Rent / Cloud Plan"
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                />
              </div>
              <div className={s.field}>
                <label>Merchant / Provider</label>
                <input
                  className={s.input}
                  value={form.merchant}
                  onChange={(e) => setForm({ ...form, merchant: e.target.value })}
                />
              </div>
              <div className={s.field}>
                <label>Amount ({currency})</label>
                <input
                  type="number"
                  step="0.01"
                  min="0.01"
                  required
                  className={s.input}
                  value={form.amount}
                  onChange={(e) => setForm({ ...form, amount: e.target.value })}
                />
              </div>
              <div className={s.field}>
                <label>Kind</label>
                <select className={s.select} value={form.kind} onChange={(e) => setForm({ ...form, kind: e.target.value })}>
                  <option value="subscription">Subscription</option>
                  <option value="utility">Utility Bill</option>
                  <option value="rent">Rent / Housing</option>
                  <option value="loan">Loan / EMI</option>
                  <option value="salary">Salary / Retainer</option>
                  <option value="other">Other</option>
                </select>
              </div>
              <div className={s.field}>
                <label>Frequency</label>
                <select className={s.select} value={form.frequency} onChange={(e) => setForm({ ...form, frequency: e.target.value })}>
                  <option value="weekly">Weekly</option>
                  <option value="biweekly">Bi-Weekly</option>
                  <option value="monthly">Monthly</option>
                  <option value="quarterly">Quarterly</option>
                  <option value="yearly">Yearly</option>
                </select>
              </div>
              <div className={s.field}>
                <label>Next Due Date</label>
                <input
                  type="date"
                  required
                  className={s.input}
                  value={form.nextDueDate}
                  onChange={(e) => setForm({ ...form, nextDueDate: e.target.value })}
                />
              </div>
              <div className={s.field}>
                <label>Category</label>
                <select
                  className={s.select}
                  value={form.categoryName}
                  onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
                >
                  {uniqueCategories.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </div>
              <div className={s.field}>
                <label>Account</label>
                <select className={s.select} value={form.accountId} onChange={(e) => setForm({ ...form, accountId: e.target.value })}>
                  <option value="">None</option>
                  {accounts.map((a) => (
                    <option key={a._id} value={a._id}>
                      {a.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div style={{ marginTop: "0.75rem", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
              <label style={{ display: "inline-flex", alignItems: "center", gap: 6, fontSize: "0.82rem", fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={form.autoLog}
                  onChange={(e) => setForm({ ...form, autoLog: e.target.checked })}
                />
                Auto-log transaction when due date arrives
              </label>
              <button type="submit" className={s.btnPrimary}>
                Save Recurring Item
              </button>
            </div>
          </form>
        )}

        {loading ? (
          <div className={s.emptyState}>Loading recurring payments...</div>
        ) : items.length === 0 ? (
          <div className={s.emptyState}>No recurring payments tracked yet.</div>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Title</th>
                  <th>Kind / Frequency</th>
                  <th>Next Due</th>
                  <th>Amount</th>
                  <th>Est. Annual</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((r) => (
                  <tr key={r._id}>
                    <td>
                      <strong>{r.title}</strong>
                      {r.merchant && <div style={{ fontSize: "0.75rem", color: "#555" }}>{r.merchant}</div>}
                    </td>
                    <td>
                      <span className={s.badge}>{r.kind}</span> · {r.frequency}
                    </td>
                    <td>{formatShortDate(r.nextDueDate)}</td>
                    <td><strong>{formatCurrency(r.amount, currency)}</strong></td>
                    <td>{formatCurrency(r.annualCost, currency)}</td>
                    <td>
                      <span
                        className={`${s.badge} ${
                          r.status === "active"
                            ? s.badgeDark
                            : r.status === "cancelled"
                              ? s.badgeDanger
                              : s.badgeWarn
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td>
                      <div style={{ display: "flex", gap: "0.35rem", flexWrap: "wrap" }}>
                        {r.status === "active" && (
                          <button
                            type="button"
                            className={`${s.btnPrimary} ${s.btnSmall}`}
                            onClick={() => handleLogNow(r._id)}
                            title="Log payment now"
                          >
                            <CheckCircle2 size={13} /> Log Paid
                          </button>
                        )}
                        {r.status === "active" ? (
                          <button
                            type="button"
                            className={`${s.btnSecondary} ${s.btnSmall}`}
                            onClick={() => handleStatusChange(r._id, "paused")}
                            title="Pause tracking"
                          >
                            <Pause size={13} />
                          </button>
                        ) : (
                          <button
                            type="button"
                            className={`${s.btnSecondary} ${s.btnSmall}`}
                            onClick={() => handleStatusChange(r._id, "active")}
                            title="Resume tracking"
                          >
                            <Play size={13} />
                          </button>
                        )}
                        {r.status !== "cancelled" && (
                          <button
                            type="button"
                            className={`${s.btnSecondary} ${s.btnSmall}`}
                            onClick={() => handleStatusChange(r._id, "cancelled")}
                            title="Stop tracking (does not cancel external subscription)"
                          >
                            <XCircle size={13} />
                          </button>
                        )}
                        <button
                          type="button"
                          className={`${s.btnDanger} ${s.btnSmall}`}
                          onClick={() => handleDelete(r._id)}
                          title="Delete"
                        >
                          <Trash2 size={13} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
