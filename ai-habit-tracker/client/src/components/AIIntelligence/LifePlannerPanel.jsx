import React, { useState } from "react";
import { Sparkles, Check } from "lucide-react";
import api from "../../utils/api";
import s from "./AIIntelligence.module.css";

export default function LifePlannerPanel({ onApplied }) {
  const [goal, setGoal] = useState("");
  const [timeframeDays, setTimeframeDays] = useState(7);
  const [dailyMinutes, setDailyMinutes] = useState(60);
  const [plan, setPlan] = useState(null);
  const [selectedIdx, setSelectedIdx] = useState([]);
  const [loading, setLoading] = useState(false);
  const [applying, setApplying] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const handleGenerate = async (e) => {
    e.preventDefault();
    if (!goal.trim()) return;
    try {
      setLoading(true);
      setError("");
      setNotice("");
      const res = await api.post("/ai-os/life-planner/generate", {
        goal: goal.trim(),
        timeframeDays: Number(timeframeDays),
        dailyMinutes: Number(dailyMinutes),
      });
      const generated = res.data.plan;
      setPlan(generated);
      setSelectedIdx((generated?.suggestedTasks || []).map((_, i) => i));
    } catch (err) {
      setError(err.response?.data?.message || "Failed to generate life plan");
    } finally {
      setLoading(false);
    }
  };

  const toggleTask = (idx) => {
    setSelectedIdx((prev) => (prev.includes(idx) ? prev.filter((x) => x !== idx) : [...prev, idx]));
  };

  const handleApply = async () => {
    if (!plan?.suggestedTasks?.length || selectedIdx.length === 0) return;
    try {
      setApplying(true);
      setError("");
      const tasksToApply = plan.suggestedTasks.filter((_, i) => selectedIdx.includes(i));
      const res = await api.post("/ai-os/life-planner/apply", { tasks: tasksToApply });
      setNotice(res.data.message);
      onApplied?.();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to apply tasks to planner");
    } finally {
      setApplying(false);
    }
  };

  return (
    <section className={s.panel} style={{ marginTop: "1.25rem" }}>
      <div className={s.header}>
        <h3 className={s.title}>
          <Sparkles size={17} /> AI Life Planner
        </h3>
        <span className={s.badge}>Confirmation Required Before Scheduling</span>
      </div>

      <form onSubmit={handleGenerate} style={{ display: "grid", gridTemplateColumns: "2fr 1fr 1fr auto", gap: "0.65rem", alignItems: "end" }}>
        <div>
          <span className={s.label}>Goal or Focus Objective</span>
          <input
            className={s.input}
            required
            placeholder="e.g. Prepare system design portfolio & run 3x/week"
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
          />
        </div>
        <div>
          <span className={s.label}>Days</span>
          <input
            type="number"
            min="3"
            max="30"
            className={s.input}
            value={timeframeDays}
            onChange={(e) => setTimeframeDays(e.target.value)}
          />
        </div>
        <div>
          <span className={s.label}>Mins / Day</span>
          <input
            type="number"
            min="15"
            max="480"
            className={s.input}
            value={dailyMinutes}
            onChange={(e) => setDailyMinutes(e.target.value)}
          />
        </div>
        <button type="submit" className={s.btnPrimary} disabled={loading}>
          {loading ? "Planning..." : "Generate Plan"}
        </button>
      </form>

      {error && <div className={s.error}>{error}</div>}
      {notice && <div className={s.card}>{notice}</div>}

      {plan && (
        <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
          <div className={s.card}>
            <span className={s.label}>Plan Summary</span>
            <p style={{ margin: 0, fontSize: "0.86rem" }}>{plan.planSummary}</p>
          </div>

          <div className={s.gridTwo}>
            <div className={s.card}>
              <span className={s.label}>Milestones</span>
              <ul className={s.list}>
                {(plan.milestones || []).map((m, i) => (
                  <li key={i}>
                    <strong>{m.title}</strong> ({m.targetWindow}) — {m.metric}
                  </li>
                ))}
              </ul>
            </div>
            <div className={s.card}>
              <span className={s.label}>Schedule & Habit Adjustments</span>
              <ul className={s.list}>
                {[...(plan.scheduleAdjustments || []), ...(plan.habitRecommendations || [])].map((a, i) => (
                  <li key={i}>{a}</li>
                ))}
              </ul>
            </div>
          </div>

          {plan.suggestedTasks?.length > 0 && (
            <div className={s.card}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                <span className={s.label}>Suggested Daily Tasks ({selectedIdx.length} selected)</span>
                <button
                  type="button"
                  className={s.btnPrimary}
                  disabled={applying || selectedIdx.length === 0}
                  onClick={handleApply}
                >
                  <Check size={14} /> {applying ? "Adding..." : "Confirm & Add to Daily Planner"}
                </button>
              </div>
              <div style={{ display: "grid", gap: "0.45rem", marginTop: "0.4rem" }}>
                {plan.suggestedTasks.map((t, i) => (
                  <label
                    key={i}
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "0.6rem",
                      padding: "0.5rem 0.65rem",
                      border: "1.5px solid #000",
                      background: "#fff",
                      fontSize: "0.83rem",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIdx.includes(i)}
                      onChange={() => toggleTask(i)}
                    />
                    <span style={{ flex: 1 }}>
                      <strong>{t.title}</strong> · {t.date} ({t.startTime}–{t.endTime})
                    </span>
                    <span className={s.badge}>{t.priority}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
