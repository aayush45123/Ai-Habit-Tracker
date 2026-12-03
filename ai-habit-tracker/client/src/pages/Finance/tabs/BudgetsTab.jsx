import React, { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, AlertTriangle, CheckCircle2 } from "lucide-react";
import api from "../../../utils/api";
import { formatCurrency } from "../financeUtils";
import s from "../FinancePage.module.css";

export default function BudgetsTab({ currency, categories, onDataChanged, refreshKey }) {
  const [budgets, setBudgets] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);

  const [form, setForm] = useState({
    name: "",
    categoryName: "ALL",
    periodType: "monthly",
    amount: "",
    startDate: "",
    endDate: "",
    alertThreshold: 80,
    rolloverEnabled: false,
    rolloverAmount: 0,
  });

  const fetchBudgets = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/finance/budgets");
      setBudgets(res.data.budgets || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load budgets");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchBudgets();
  }, [fetchBudgets, refreshKey]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setError("");
      await api.post("/finance/budgets", {
        ...form,
        amount: Number(form.amount),
        alertThreshold: Number(form.alertThreshold),
        rolloverAmount: Number(form.rolloverAmount || 0),
        startDate: form.periodType === "custom" ? form.startDate : null,
        endDate: form.periodType === "custom" ? form.endDate : null,
      });
      setShowForm(false);
      setForm({
        name: "",
        categoryName: "ALL",
        periodType: "monthly",
        amount: "",
        startDate: "",
        endDate: "",
        alertThreshold: 80,
        rolloverEnabled: false,
        rolloverAmount: 0,
      });
      fetchBudgets();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create budget");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this budget?")) return;
    try {
      await api.delete(`/finance/budgets/${id}`);
      fetchBudgets();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Delete failed");
    }
  };

  const expenseCategories = categories.filter((c) => c.type === "expense");

  return (
    <div className={s.panel}>
      <div className={s.panelHeader}>
        <h3 className={s.panelTitle}>Budgeting Engine</h3>
        <button type="button" className={`${s.btnPrimary} ${s.btnSmall}`} onClick={() => setShowForm((v) => !v)}>
          <Plus size={14} /> {showForm ? "Close Form" : "New Budget"}
        </button>
      </div>

      {error && <div className={s.noticeError}>{error}</div>}

      {showForm && (
        <form onSubmit={handleCreate} style={{ border: "2px solid #000", padding: "1rem", background: "#fafafa" }}>
          <div className={s.formGrid}>
            <div className={s.field}>
              <label>Budget Name</label>
              <input
                className={s.input}
                required
                placeholder="e.g. Monthly Dining Cap"
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
              />
            </div>
            <div className={s.field}>
              <label>Category</label>
              <select
                className={s.select}
                value={form.categoryName}
                onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
              >
                <option value="ALL">ALL (Overall Budget)</option>
                {expenseCategories.map((c) => (
                  <option key={c._id} value={c.name}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <div className={s.field}>
              <label>Period Type</label>
              <select
                className={s.select}
                value={form.periodType}
                onChange={(e) => setForm({ ...form, periodType: e.target.value })}
              >
                <option value="monthly">Monthly</option>
                <option value="yearly">Yearly</option>
                <option value="custom">Custom Range</option>
              </select>
            </div>
            <div className={s.field}>
              <label>Limit Amount ({currency})</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                className={s.input}
                value={form.amount}
                onChange={(e) => setForm({ ...form, amount: e.target.value })}
              />
            </div>
            {form.periodType === "custom" && (
              <>
                <div className={s.field}>
                  <label>Start Date</label>
                  <input
                    type="date"
                    required
                    className={s.input}
                    value={form.startDate}
                    onChange={(e) => setForm({ ...form, startDate: e.target.value })}
                  />
                </div>
                <div className={s.field}>
                  <label>End Date</label>
                  <input
                    type="date"
                    required
                    className={s.input}
                    value={form.endDate}
                    onChange={(e) => setForm({ ...form, endDate: e.target.value })}
                  />
                </div>
              </>
            )}
            <div className={s.field}>
              <label>Warning Threshold (%)</label>
              <input
                type="number"
                min="10"
                max="100"
                className={s.input}
                value={form.alertThreshold}
                onChange={(e) => setForm({ ...form, alertThreshold: e.target.value })}
              />
            </div>
            <div className={s.field}>
              <label>Rollover Carryover ({currency})</label>
              <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
                <input
                  type="checkbox"
                  checked={form.rolloverEnabled}
                  onChange={(e) => setForm({ ...form, rolloverEnabled: e.target.checked })}
                />
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  disabled={!form.rolloverEnabled}
                  className={s.input}
                  value={form.rolloverAmount}
                  onChange={(e) => setForm({ ...form, rolloverAmount: e.target.value })}
                />
              </div>
            </div>
          </div>
          <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className={s.btnPrimary}>
              Save Budget
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className={s.emptyState}>Loading budgets...</div>
      ) : budgets.length === 0 ? (
        <div className={s.emptyState}>No budgets created yet. Add a monthly or category budget above.</div>
      ) : (
        <div className={s.gridTwoEqual}>
          {budgets.map((b) => (
            <div key={b._id} className={s.kpiCard} style={{ gap: "0.65rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "0.5rem" }}>
                <div>
                  <strong style={{ fontSize: "1rem" }}>{b.name}</strong>
                  <div style={{ fontSize: "0.76rem", color: "#555" }}>
                    {b.categoryName} · {b.periodType.toUpperCase()} ({b.periodStart} to {b.periodEnd})
                  </div>
                </div>
                <button
                  type="button"
                  className={`${s.btnDanger} ${s.btnSmall}`}
                  onClick={() => handleDelete(b._id)}
                  title="Delete budget"
                >
                  <Trash2 size={13} />
                </button>
              </div>

              <div className={s.progressTrack}>
                <div
                  className={`${s.progressFill} ${b.isOverrun ? s.progressOver : b.isWarning ? s.progressWarn : ""}`}
                  style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 700 }}>
                <span>
                  Spent: {formatCurrency(b.spent, currency)} ({b.utilizationPct}%)
                </span>
                <span>Limit: {formatCurrency(b.effectiveLimit, currency)}</span>
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.45rem", fontSize: "0.76rem", background: "#fafafa", padding: "0.55rem", border: "1.5px solid #e0e0e0" }}>
                <div>
                  <span style={{ color: "#555" }}>Remaining: </span>
                  <strong>{formatCurrency(b.remaining, currency)}</strong>
                </div>
                <div>
                  <span style={{ color: "#555" }}>Daily Velocity: </span>
                  <strong>{formatCurrency(b.dailyVelocity, currency)}/d</strong>
                </div>
                <div>
                  <span style={{ color: "#555" }}>Projected End: </span>
                  <strong>{formatCurrency(b.projectedSpend, currency)}</strong>
                </div>
                <div>
                  <span style={{ color: "#555" }}>Prev Period: </span>
                  <strong>{formatCurrency(b.prevSpent, currency)}</strong>
                </div>
              </div>

              <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap" }}>
                {b.isOverrun ? (
                  <span className={`${s.badge} ${s.badgeDanger}`}>
                    <AlertTriangle size={12} /> Budget Exceeded
                  </span>
                ) : b.isWarning ? (
                  <span className={`${s.badge} ${s.badgeWarn}`}>
                    <AlertTriangle size={12} /> Approaching Limit ({b.alertThreshold}%+)
                  </span>
                ) : (
                  <span className={s.badge}>
                    <CheckCircle2 size={12} /> On Track
                  </span>
                )}
                {b.isProjectedOverrun && !b.isOverrun && (
                  <span className={`${s.badge} ${s.badgeWarn}`}>Projected Overrun</span>
                )}
                {b.rolloverEnabled && <span className={s.badge}>Rollover Active</span>}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
