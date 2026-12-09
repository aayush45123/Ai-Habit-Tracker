import React, { useEffect, useState } from "react";
import { Cpu, RefreshCw } from "lucide-react";
import api from "../../utils/api";
import s from "./AIIntelligence.module.css";

export default function LifeCoachWidget() {
  const [coaching, setCoaching] = useState(null);
  const [usage, setUsage] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const loadData = async (force = false) => {
    try {
      if (force) setRefreshing(true);
      else setLoading(true);
      setError("");
      const [coachRes, usageRes] = await Promise.all([
        api.get(`/ai-os/life-coach${force ? "?refresh=true" : ""}`),
        api.get("/ai-os/usage"),
      ]);
      setCoaching(coachRes.data.coaching || null);
      setUsage(usageRes.data || null);
    } catch (err) {
      setError(err.response?.data?.message || "Unable to load AI Life Coach");
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    loadData(false);
  }, []);

  return (
    <section className={s.panel} style={{ marginBottom: "1.5rem" }}>
      <div className={s.header}>
        <h3 className={s.title}>
          <Cpu size={17} /> AI Personal Life Coach
        </h3>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem", flexWrap: "wrap" }}>
          {usage && (
            <span className={`${s.badge} ${usage.plan === "pro" ? s.badgeDark : ""}`}>
              {usage.plan.toUpperCase()} · {usage.usage?.dailyUsed ?? 0}/{usage.usage?.dailyLimit ?? 15} today ·{" "}
              {usage.monthlyTokens?.totalTokens ?? 0} tokens/mo
            </span>
          )}
          <button
            type="button"
            className={s.btnSecondary}
            disabled={refreshing}
            onClick={() => loadData(true)}
          >
            <RefreshCw size={13} /> {refreshing ? "Refreshing..." : "Refresh Brief"}
          </button>
        </div>
      </div>

      {error && <div className={s.error}>{error}</div>}

      {loading ? (
        <div className={s.empty}>Analyzing habits, focus, fitness, and goals...</div>
      ) : coaching ? (
        <>
          <div className={s.card}>
            <span className={s.label}>Daily Coaching Brief</span>
            <p style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.55 }}>{coaching.dailyBrief}</p>
          </div>
          <div className={s.gridTwo}>
            <div className={s.card}>
              <span className={s.label}>Today&apos;s Priorities</span>
              <ul className={s.list}>
                {(coaching.todayPriorities || []).map((p, i) => (
                  <li key={i}>{p}</li>
                ))}
              </ul>
            </div>
            <div className={s.card}>
              <span className={s.label}>Watchlist & Obstacles</span>
              <ul className={s.list}>
                {[...(coaching.inconsistentHabits || []), ...(coaching.recurringObstacles || [])]
                  .slice(0, 4)
                  .map((item, i) => (
                    <li key={i}>{item}</li>
                  ))}
              </ul>
            </div>
          </div>
        </>
      ) : null}
    </section>
  );
}
