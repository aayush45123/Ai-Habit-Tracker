import React, { useEffect, useState, useCallback } from "react";
import { Sparkles, Calendar, RefreshCw, ChevronLeft, ChevronRight } from "lucide-react";
import api from "../../utils/api";
import s from "./AIIntelligence.module.css";

export default function GrowthIntelligencePanel() {
  const [report, setReport] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [pagination, setPagination] = useState({ page: 1, totalPages: 1 });
  const [loadingReport, setLoadingReport] = useState(true);
  const [generatingReview, setGeneratingReview] = useState(false);
  const [error, setError] = useState("");

  const loadGrowth = useCallback(async (refresh = false) => {
    try {
      setLoadingReport(true);
      setError("");
      const res = await api.get(`/ai-os/growth-intelligence${refresh ? "?refresh=true" : ""}`);
      setReport(res.data.report || null);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load Growth Intelligence");
    } finally {
      setLoadingReport(false);
    }
  }, []);

  const loadReviews = useCallback(async (page = 1) => {
    try {
      const res = await api.get("/ai-os/weekly-reviews", { params: { page, limit: 3 } });
      setReviews(res.data.items || []);
      setPagination(res.data.pagination || { page: 1, totalPages: 1 });
    } catch {
      // silent
    }
  }, []);

  useEffect(() => {
    loadGrowth(false);
    loadReviews(1);
  }, [loadGrowth, loadReviews]);

  const handleGenerateWeekly = async () => {
    try {
      setGeneratingReview(true);
      setError("");
      await api.post("/ai-os/weekly-reviews/generate", { forceRefresh: true });
      await loadReviews(1);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to generate weekly review");
    } finally {
      setGeneratingReview(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem", marginTop: "1.5rem" }}>
      {error && <div className={s.error}>{error}</div>}

      {/* 8-Section AI Growth Intelligence Report */}
      <section className={s.panel}>
        <div className={s.header}>
          <h3 className={s.title}>
            <Sparkles size={17} /> AI Growth Intelligence Report
          </h3>
          <button
            type="button"
            className={s.btnSecondary}
            disabled={loadingReport}
            onClick={() => loadGrowth(true)}
          >
            <RefreshCw size={13} /> {loadingReport ? "Analyzing..." : "Regenerate Report"}
          </button>
        </div>

        {loadingReport ? (
          <div className={s.empty}>Compiling cross-domain Growth Intelligence...</div>
        ) : report ? (
          <>
            <div className={s.card}>
              <span className={s.label}>Overall Performance Summary</span>
              <p style={{ margin: 0, fontSize: "0.88rem", lineHeight: 1.55 }}>{report.overallSummary}</p>
            </div>

            <div className={s.gridTwo}>
              <div className={s.card}>
                <span className={s.label}>Major Achievements</span>
                <ul className={s.list}>
                  {(report.majorAchievements || []).map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className={s.card}>
                <span className={s.label}>Areas Requiring Improvement</span>
                <ul className={s.list}>
                  {(report.areasRequiringImprovement || []).map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className={s.card}>
                <span className={s.label}>Consistency Analysis</span>
                <p style={{ margin: 0, fontSize: "0.84rem" }}>{report.consistencyAnalysis}</p>
              </div>
              <div className={s.card}>
                <span className={s.label}>Productivity & Goal Progress</span>
                <p style={{ margin: 0, fontSize: "0.84rem" }}>
                  {report.productivityAnalysis} {report.goalProgress}
                </p>
              </div>
              <div className={s.card}>
                <span className={s.label}>Actionable Recommendations</span>
                <ul className={s.list}>
                  {(report.actionableRecommendations || []).map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
              <div className={s.card}>
                <span className={s.label}>Next-Week Targets</span>
                <ul className={s.list}>
                  {(report.nextWeekTargets || []).map((x, i) => <li key={i}>{x}</li>)}
                </ul>
              </div>
            </div>
          </>
        ) : null}
      </section>

      {/* AI Weekly Review History */}
      <section className={s.panel}>
        <div className={s.header}>
          <h3 className={s.title}>
            <Calendar size={17} /> AI Weekly Review System
          </h3>
          <button
            type="button"
            className={s.btnPrimary}
            disabled={generatingReview}
            onClick={handleGenerateWeekly}
          >
            {generatingReview ? "Generating..." : "Generate This Week's Review"}
          </button>
        </div>

        {reviews.length === 0 ? (
          <div className={s.empty}>
            No weekly reviews saved yet. Reviews auto-generate every Sunday evening or on demand above.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "0.9rem" }}>
            {reviews.map((rev) => (
              <div key={rev._id} className={s.card} style={{ background: "#fff" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "0.5rem" }}>
                  <strong>{rev.title || rev.periodKey}</strong>
                  <span className={s.badge}>{rev.isAutoGenerated ? "Auto" : "Manual"}</span>
                </div>
                <p style={{ margin: "0.25rem 0", fontSize: "0.86rem" }}>{rev.data?.summary}</p>
                <div style={{ fontSize: "0.8rem", color: "#444" }}>{rev.data?.weekOverWeekComparison}</div>
                <div className={s.gridTwo} style={{ marginTop: "0.4rem" }}>
                  <div>
                    <span className={s.label}>3 Achievements</span>
                    <ul className={s.list}>
                      {(rev.data?.achievements || []).map((a, i) => <li key={i}>{a}</li>)}
                    </ul>
                  </div>
                  <div>
                    <span className={s.label}>3 Improvement Areas</span>
                    <ul className={s.list}>
                      {(rev.data?.improvementAreas || []).map((a, i) => <li key={i}>{a}</li>)}
                    </ul>
                  </div>
                </div>
              </div>
            ))}

            {pagination.totalPages > 1 && (
              <div style={{ display: "flex", justifyContent: "flex-end", gap: "0.5rem" }}>
                <button
                  type="button"
                  className={s.btnSecondary}
                  disabled={pagination.page <= 1}
                  onClick={() => loadReviews(pagination.page - 1)}
                >
                  <ChevronLeft size={14} /> Prev
                </button>
                <button
                  type="button"
                  className={s.btnSecondary}
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => loadReviews(pagination.page + 1)}
                >
                  Next <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
