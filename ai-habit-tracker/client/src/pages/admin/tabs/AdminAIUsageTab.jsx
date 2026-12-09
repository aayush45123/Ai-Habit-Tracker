import React, { useEffect, useState } from "react";
import api from "../../../utils/api";
import s from "../../../components/AIIntelligence/AIIntelligence.module.css";

export default function AdminAIUsageTab() {
  const [stats, setStats] = useState(null);
  const [configForm, setConfigForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  const loadStats = async () => {
    try {
      const res = await api.get("/ai-os/admin/usage");
      setStats(res.data);
      setConfigForm(res.data.config);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load AI usage stats");
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const handleSaveQuotas = async (e) => {
    e.preventDefault();
    if (!configForm) return;
    try {
      setSaving(true);
      setError("");
      setNotice("");
      await api.put("/ai-os/admin/quotas", {
        enforceQuotas: Boolean(configForm.enforceQuotas),
        freeDailyLimit: Number(configForm.freeDailyLimit),
        freeMonthlyLimit: Number(configForm.freeMonthlyLimit),
        proDailyLimit: Number(configForm.proDailyLimit),
        proMonthlyLimit: Number(configForm.proMonthlyLimit),
      });
      setNotice("AI quota configuration updated.");
      loadStats();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to update AI quotas");
    } finally {
      setSaving(false);
    }
  };

  if (!stats) {
    return <div className={s.empty}>{error || "Loading AI token usage & quota configuration..."}</div>;
  }

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {error && <div className={s.error}>{error}</div>}
      {notice && <div className={s.card}>{notice}</div>}

      <div className={s.panel}>
        <div className={s.header}>
          <h3 className={s.title}>Monthly AI Telemetry ({stats.monthKey})</h3>
        </div>
        <div className={s.gridTwo}>
          <div className={s.card}>
            <span className={s.label}>Total Calls & Tokens</span>
            <strong>{stats.totals.totalCalls} calls · {stats.totals.totalTokens} tokens</strong>
            <span style={{ fontSize: "0.78rem", color: "#555" }}>
              Input: {stats.totals.inputTokens} | Output: {stats.totals.outputTokens} | Fallbacks: {stats.totals.fallbackCount}
            </span>
          </div>
          <div className={s.card}>
            <span className={s.label}>Usage by Model</span>
            <ul className={s.list}>
              {(stats.byModel || []).map((m) => (
                <li key={m._id}>
                  <strong>{m._id}</strong>: {m.calls} calls · {m.totalTokens} tokens · {Math.round(m.avgLatencyMs || 0)}ms avg
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>

      {configForm && (
        <form onSubmit={handleSaveQuotas} className={s.panel}>
          <div className={s.header}>
            <h3 className={s.title}>Free & Pro AI Quota Controls</h3>
            <button type="submit" className={s.btnPrimary} disabled={saving}>
              {saving ? "Saving..." : "Save Quotas"}
            </button>
          </div>
          <label style={{ display: "inline-flex", alignItems: "center", gap: "0.5rem", fontSize: "0.86rem", fontWeight: 700 }}>
            <input
              type="checkbox"
              checked={Boolean(configForm.enforceQuotas)}
              onChange={(e) => setConfigForm({ ...configForm, enforceQuotas: e.target.checked })}
            />
            Enforce AI Quotas (leave unchecked in development mode)
          </label>
          <div className={s.gridTwo}>
            <div className={s.card}>
              <span className={s.label}>Free Daily Limit</span>
              <input
                type="number"
                className={s.input}
                value={configForm.freeDailyLimit}
                onChange={(e) => setConfigForm({ ...configForm, freeDailyLimit: e.target.value })}
              />
            </div>
            <div className={s.card}>
              <span className={s.label}>Free Monthly Limit</span>
              <input
                type="number"
                className={s.input}
                value={configForm.freeMonthlyLimit}
                onChange={(e) => setConfigForm({ ...configForm, freeMonthlyLimit: e.target.value })}
              />
            </div>
            <div className={s.card}>
              <span className={s.label}>Pro Daily Limit</span>
              <input
                type="number"
                className={s.input}
                value={configForm.proDailyLimit}
                onChange={(e) => setConfigForm({ ...configForm, proDailyLimit: e.target.value })}
              />
            </div>
            <div className={s.card}>
              <span className={s.label}>Pro Monthly Limit</span>
              <input
                type="number"
                className={s.input}
                value={configForm.proMonthlyLimit}
                onChange={(e) => setConfigForm({ ...configForm, proMonthlyLimit: e.target.value })}
              />
            </div>
          </div>
        </form>
      )}
    </div>
  );
}
