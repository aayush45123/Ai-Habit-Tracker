import React, { useEffect, useState } from "react";
import { Activity, RefreshCw } from "lucide-react";
import api from "../../utils/api";
import s from "./AIIntelligence.module.css";

export default function FitnessIntelligencePanel() {
  const [report, setReport] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadFitnessAI = async (refresh = false) => {
    try {
      setLoading(true);
      setError("");
      const res = await api.get(`/ai-os/fitness-intelligence${refresh ? "?refresh=true" : ""}`);
      setReport(res.data.report || null);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load AI Fitness Intelligence");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadFitnessAI(false);
  }, []);

  return (
    <section className={s.panel} style={{ marginTop: "1.25rem" }}>
      <div className={s.header}>
        <h3 className={s.title}>
          <Activity size={17} /> AI Fitness Intelligence
        </h3>
        <button
          type="button"
          className={s.btnSecondary}
          disabled={loading}
          onClick={() => loadFitnessAI(true)}
        >
          <RefreshCw size={13} /> {loading ? "Analyzing..." : "Refresh Analysis"}
        </button>
      </div>

      {error && <div className={s.error}>{error}</div>}

      {loading ? (
        <div className={s.empty}>Analyzing workout volume, progressive overload, and muscle coverage...</div>
      ) : report ? (
        <>
          <div className={s.card}>
            <span className={s.label}>Performance Summary</span>
            <p style={{ margin: 0, fontSize: "0.87rem", lineHeight: 1.55 }}>{report.performanceSummary}</p>
          </div>
          <div className={s.gridTwo}>
            <div className={s.card}>
              <span className={s.label}>Progressive Overload Suggestions</span>
              <ul className={s.list}>
                {(report.progressiveOverloadSuggestions || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
            <div className={s.card}>
              <span className={s.label}>Recovery & Rest Recommendations</span>
              <ul className={s.list}>
                {(report.recoveryRecommendations || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
            <div className={s.card}>
              <span className={s.label}>Muscle-Group Coverage</span>
              <p style={{ margin: 0, fontSize: "0.84rem" }}>{report.muscleGroupCoverage}</p>
            </div>
            <div className={s.card}>
              <span className={s.label}>Goal Alignment & Monthly Highlights</span>
              <p style={{ margin: "0 0 0.35rem", fontSize: "0.84rem" }}>{report.goalProgressAnalysis}</p>
              <ul className={s.list}>
                {(report.monthlyHighlights || []).map((x, i) => <li key={i}>{x}</li>)}
              </ul>
            </div>
          </div>
          <div style={{ fontSize: "0.74rem", color: "#555" }}>
            Informational training guidance only — your active workout timetable is never modified automatically.
          </div>
        </>
      ) : null}
    </section>
  );
}
