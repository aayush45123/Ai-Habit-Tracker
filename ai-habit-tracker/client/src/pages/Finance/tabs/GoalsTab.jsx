import React, { useState, useEffect, useCallback } from "react";
import { Plus, Trash2, Target } from "lucide-react";
import api from "../../../utils/api";
import { formatCurrency, formatShortDate } from "../financeUtils";
import s from "../FinancePage.module.css";

export default function GoalsTab({ currency, onDataChanged, refreshKey }) {
  const [goals, setGoals] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [contribGoal, setContribGoal] = useState(null);
  const [contribAmount, setContribAmount] = useState("");
  const [contribNote, setContribNote] = useState("");

  const [form, setForm] = useState({
    title: "",
    category: "emergency_fund",
    targetAmount: "",
    currentAmount: "0",
    targetDate: "",
    monthlyContribution: "0",
    notes: "",
  });

  const fetchGoals = useCallback(async () => {
    try {
      setLoading(true);
      const res = await api.get("/finance/goals");
      setGoals(res.data.goals || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load goals");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals, refreshKey]);

  const handleCreate = async (e) => {
    e.preventDefault();
    try {
      setError("");
      await api.post("/finance/goals", {
        ...form,
        targetAmount: Number(form.targetAmount),
        currentAmount: Number(form.currentAmount || 0),
        monthlyContribution: Number(form.monthlyContribution || 0),
      });
      setShowForm(false);
      setForm({
        title: "",
        category: "emergency_fund",
        targetAmount: "",
        currentAmount: "0",
        targetDate: "",
        monthlyContribution: "0",
        notes: "",
      });
      fetchGoals();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to create goal");
    }
  };

  const handleContribute = async (e) => {
    e.preventDefault();
    if (!contribGoal) return;
    try {
      await api.post(`/finance/goals/${contribGoal._id}/contribute`, {
        amount: Number(contribAmount),
        note: contribNote,
      });
      setContribGoal(null);
      setContribAmount("");
      setContribNote("");
      fetchGoals();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to record contribution");
    }
  };

  const handleDelete = async (id) => {
    if (!window.confirm("Delete this financial goal?")) return;
    try {
      await api.delete(`/finance/goals/${id}`);
      fetchGoals();
      onDataChanged?.();
    } catch (err) {
      setError(err.response?.data?.message || "Delete failed");
    }
  };

  return (
    <div className={s.panel}>
      <div className={s.panelHeader}>
        <h3 className={s.panelTitle}>Financial Goals</h3>
        <button type="button" className={`${s.btnPrimary} ${s.btnSmall}`} onClick={() => setShowForm((v) => !v)}>
          <Plus size={14} /> {showForm ? "Close Form" : "New Goal"}
        </button>
      </div>

      {error && <div className={s.noticeError}>{error}</div>}

      {showForm && (
        <form onSubmit={handleCreate} style={{ border: "2px solid #000", padding: "1rem", background: "#fafafa" }}>
          <div className={s.formGrid}>
            <div className={s.field}>
              <label>Goal Title</label>
              <input
                className={s.input}
                required
                placeholder="e.g. 6-Month Emergency Fund"
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
              />
            </div>
            <div className={s.field}>
              <label>Category</label>
              <select className={s.select} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                <option value="emergency_fund">Emergency Fund</option>
                <option value="vehicle">Vehicle</option>
                <option value="travel">Travel Savings</option>
                <option value="education">Education</option>
                <option value="savings">Personal Savings</option>
                <option value="investment">Investment</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div className={s.field}>
              <label>Target Amount ({currency})</label>
              <input
                type="number"
                min="1"
                step="0.01"
                required
                className={s.input}
                value={form.targetAmount}
                onChange={(e) => setForm({ ...form, targetAmount: e.target.value })}
              />
            </div>
            <div className={s.field}>
              <label>Current Savings ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className={s.input}
                value={form.currentAmount}
                onChange={(e) => setForm({ ...form, currentAmount: e.target.value })}
              />
            </div>
            <div className={s.field}>
              <label>Target Date</label>
              <input
                type="date"
                required
                className={s.input}
                value={form.targetDate}
                onChange={(e) => setForm({ ...form, targetDate: e.target.value })}
              />
            </div>
            <div className={s.field}>
              <label>Monthly Contribution ({currency})</label>
              <input
                type="number"
                min="0"
                step="0.01"
                className={s.input}
                value={form.monthlyContribution}
                onChange={(e) => setForm({ ...form, monthlyContribution: e.target.value })}
              />
            </div>
          </div>
          <div style={{ marginTop: "0.9rem", display: "flex", justifyContent: "flex-end" }}>
            <button type="submit" className={s.btnPrimary}>
              Create Goal
            </button>
          </div>
        </form>
      )}

      {contribGoal && (
        <form onSubmit={handleContribute} style={{ border: "2px solid #000", padding: "1rem", background: "#f5f5f5" }}>
          <div style={{ fontWeight: 800, marginBottom: "0.6rem" }}>
            Add Contribution to: {contribGoal.title}
          </div>
          <div className={s.formGrid}>
            <div className={s.field}>
              <label>Amount ({currency})</label>
              <input
                type="number"
                min="0.01"
                step="0.01"
                required
                className={s.input}
                value={contribAmount}
                onChange={(e) => setContribAmount(e.target.value)}
              />
            </div>
            <div className={s.field}>
              <label>Note</label>
              <input
                className={s.input}
                placeholder="Optional note"
                value={contribNote}
                onChange={(e) => setContribNote(e.target.value)}
              />
            </div>
          </div>
          <div style={{ marginTop: "0.75rem", display: "flex", gap: "0.5rem", justifyContent: "flex-end" }}>
            <button type="button" className={s.btnSecondary} onClick={() => setContribGoal(null)}>
              Cancel
            </button>
            <button type="submit" className={s.btnPrimary}>
              Record Contribution
            </button>
          </div>
        </form>
      )}

      {loading ? (
        <div className={s.emptyState}>Loading financial goals...</div>
      ) : goals.length === 0 ? (
        <div className={s.emptyState}>No financial goals yet. Create your first savings goal above.</div>
      ) : (
        <div className={s.gridTwoEqual}>
          {goals.map((g) => (
            <div key={g._id} className={s.kpiCard} style={{ gap: "0.65rem" }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
                <div>
                  <strong style={{ fontSize: "1rem", display: "flex", alignItems: "center", gap: 6 }}>
                    <Target size={15} /> {g.title}
                  </strong>
                  <div style={{ fontSize: "0.75rem", color: "#555" }}>
                    {g.category.replace("_", " ").toUpperCase()} · Target {formatShortDate(g.targetDate)}
                  </div>
                </div>
                <button type="button" className={`${s.btnDanger} ${s.btnSmall}`} onClick={() => handleDelete(g._id)}>
                  <Trash2 size={13} />
                </button>
              </div>

              <div className={s.progressTrack}>
                <div className={s.progressFill} style={{ width: `${g.completionPct}%` }} />
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 700 }}>
                <span>
                  {formatCurrency(g.currentAmount, currency)} saved ({g.completionPct}%)
                </span>
                <span>Target: {formatCurrency(g.targetAmount, currency)}</span>
              </div>

              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", fontSize: "0.77rem" }}>
                <span>
                  Monthly Plan: <strong>{formatCurrency(g.monthlyContribution, currency)}</strong>
                </span>
                <button
                  type="button"
                  className={`${s.btnPrimary} ${s.btnSmall}`}
                  onClick={() => setContribGoal(g)}
                >
                  + Add Funds
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
