import React, { useState, useEffect, useCallback } from "react";
import { Sparkles, Send, RefreshCw } from "lucide-react";
import api from "../../../utils/api";
import s from "../FinancePage.module.css";

const QUICK_PROMPTS = [
  "Where did most of my money go this month?",
  "Which category increased the most compared to last month?",
  "How much can I save if I reduce my dining expenses by 15%?",
  "Predict my expenses for the next month.",
];

export default function AIInsightsTab({ refreshKey }) {
  const [report, setReport] = useState(null);
  const [reportDate, setReportDate] = useState(null);
  const [qaHistory, setQaHistory] = useState([]);
  const [question, setQuestion] = useState("");
  const [generating, setGenerating] = useState(false);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState("");

  const fetchHistory = useCallback(async () => {
    try {
      const res = await api.get("/finance/ai/insights");
      setReport(res.data.latestReport || null);
      setReportDate(res.data.reportUpdatedAt || null);
      setQaHistory(res.data.qaHistory || []);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load AI insights");
    }
  }, []);

  useEffect(() => {
    fetchHistory();
  }, [fetchHistory, refreshKey]);

  const handleGenerateReport = async () => {
    try {
      setGenerating(true);
      setError("");
      const res = await api.post("/finance/ai/report");
      setReport(res.data.report);
      setReportDate(new Date().toISOString());
    } catch (err) {
      setError(err.response?.data?.message || "Failed to generate AI financial report");
    } finally {
      setGenerating(false);
    }
  };

  const handleAsk = async (qText) => {
    const query = (qText ?? question).trim();
    if (!query || asking) return;
    try {
      setAsking(true);
      setError("");
      if (!qText) setQuestion("");
      const res = await api.post("/finance/ai/ask", { question: query });
      setQaHistory((prev) => [...prev, res.data.item]);
    } catch (err) {
      setError(err.response?.data?.message || "AI assistant request failed");
    } finally {
      setAsking(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {error && <div className={s.noticeError}>{error}</div>}

      {/* Monthly Intelligence Report */}
      <div className={s.panel}>
        <div className={s.panelHeader}>
          <div>
            <h3 className={s.panelTitle}>AI Financial Intelligence Report</h3>
            {reportDate && (
              <div style={{ fontSize: "0.75rem", color: "#555" }}>
                Last generated: {new Date(reportDate).toLocaleString()}
              </div>
            )}
          </div>
          <button
            type="button"
            className={`${s.btnPrimary} ${s.btnSmall}`}
            disabled={generating}
            onClick={handleGenerateReport}
          >
            <RefreshCw size={14} /> {generating ? "Analyzing..." : "Generate Monthly Report"}
          </button>
        </div>

        {!report ? (
          <div className={s.emptyState}>
            Click "Generate Monthly Report" to analyze your real spending patterns, anomalies, and savings opportunities.
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
            <div style={{ border: "2px solid #000", padding: "0.95rem", background: "#fafafa" }}>
              <div className={s.kpiLabel} style={{ marginBottom: "0.35rem" }}>Executive Summary</div>
              <p style={{ margin: 0, fontSize: "0.9rem", lineHeight: 1.55 }}>{report.executiveSummary}</p>
            </div>

            <div className={s.gridTwoEqual}>
              <div style={{ border: "2px solid #000", padding: "0.95rem" }}>
                <div className={s.kpiLabel} style={{ marginBottom: "0.5rem" }}>Unusual Spending</div>
                <ul style={{ margin: 0, paddingLeft: "1.15rem", fontSize: "0.84rem", display: "grid", gap: "0.35rem" }}>
                  {(report.unusualSpending || []).map((u, idx) => (
                    <li key={idx}>{u}</li>
                  ))}
                </ul>
              </div>

              <div style={{ border: "2px solid #000", padding: "0.95rem" }}>
                <div className={s.kpiLabel} style={{ marginBottom: "0.5rem" }}>Budget Optimizations</div>
                <ul style={{ margin: 0, paddingLeft: "1.15rem", fontSize: "0.84rem", display: "grid", gap: "0.35rem" }}>
                  {(report.budgetOptimizations || []).map((b, idx) => (
                    <li key={idx}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>

            {report.reductionOpportunities?.length > 0 && (
              <div style={{ border: "2px solid #000", padding: "0.95rem" }}>
                <div className={s.kpiLabel} style={{ marginBottom: "0.5rem" }}>Expense Reduction Opportunities</div>
                <div style={{ display: "grid", gap: "0.55rem" }}>
                  {report.reductionOpportunities.map((opp, idx) => (
                    <div key={idx} style={{ background: "#fafafa", border: "1.5px solid #e0e0e0", padding: "0.65rem" }}>
                      <strong>
                        {opp.area} · Est. Savings: {opp.estimatedMonthlySavings}
                      </strong>
                      <div style={{ fontSize: "0.82rem", color: "#444", marginTop: 2 }}>{opp.action}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Natural Language Financial Q&A */}
      <div className={s.panel}>
        <div className={s.panelHeader}>
          <h3 className={s.panelTitle}>Ask Financial Assistant</h3>
        </div>

        <div className={s.aiPromptChips}>
          {QUICK_PROMPTS.map((p) => (
            <button key={p} type="button" className={s.chipBtn} onClick={() => handleAsk(p)}>
              <Sparkles size={12} style={{ marginRight: 4 }} />
              {p}
            </button>
          ))}
        </div>

        <div className={s.aiChatList}>
          {qaHistory.length === 0 ? (
            <div style={{ fontSize: "0.85rem", color: "#555" }}>
              Ask any question about your transactions, categories, budgets, or next-month forecast.
            </div>
          ) : (
            qaHistory.map((item) => (
              <div key={item._id} style={{ display: "flex", flexDirection: "column", gap: "0.35rem" }}>
                <div style={{ alignSelf: "flex-end", background: "#000", color: "#fff", padding: "0.55rem 0.85rem", fontSize: "0.84rem", fontWeight: 700, maxWidth: "85%" }}>
                  {item.question}
                </div>
                <div style={{ alignSelf: "flex-start", background: "#fff", border: "2px solid #000", padding: "0.7rem 0.9rem", fontSize: "0.85rem", lineHeight: 1.55, whiteSpace: "pre-line", maxWidth: "90%" }}>
                  {item.answer}
                </div>
              </div>
            ))
          )}
          {asking && <div style={{ fontSize: "0.84rem", fontWeight: 700 }}>Analyzing your financial records...</div>}
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleAsk();
          }}
          style={{ display: "flex", gap: "0.6rem" }}
        >
          <input
            className={s.input}
            placeholder="Ask about your spending, savings rate, or category trends..."
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            disabled={asking}
          />
          <button type="submit" className={s.btnPrimary} disabled={asking || !question.trim()}>
            <Send size={14} /> Ask
          </button>
        </form>
      </div>
    </div>
  );
}
