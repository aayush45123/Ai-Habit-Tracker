import React, { useState, useEffect, useCallback } from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  LineChart,
  Line,
  AreaChart,
  Area,
  PieChart,
  Pie,
  Cell,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import { AlertTriangle, TrendingUp } from "lucide-react";
import api from "../../../utils/api";
import { formatCurrency, formatShortDate } from "../financeUtils";
import s from "../FinancePage.module.css";

const MONO_PALETTE = ["#000000", "#333333", "#595959", "#808080", "#a6a6a6", "#cccccc"];

export default function AnalyticsTab({ currency, categories, refreshKey }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filters, setFilters] = useState({
    startDate: "",
    endDate: "",
    category: "ALL",
  });

  const fetchAnalytics = useCallback(async () => {
    try {
      setLoading(true);
      setError("");
      const res = await api.get("/finance/analytics", { params: filters });
      setData(res.data);
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load analytics");
    } finally {
      setLoading(false);
    }
  }, [filters]);

  useEffect(() => {
    fetchAnalytics();
  }, [fetchAnalytics, refreshKey]);

  const uniqueCategories = Array.from(new Set(categories.map((c) => c.name)));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {/* Filter Bar */}
      <div className={s.panel}>
        <div className={s.filterBar}>
          <div className={s.field}>
            <label>Start Date</label>
            <input
              type="date"
              className={s.input}
              value={filters.startDate}
              onChange={(e) => setFilters((p) => ({ ...p, startDate: e.target.value }))}
            />
          </div>
          <div className={s.field}>
            <label>End Date</label>
            <input
              type="date"
              className={s.input}
              value={filters.endDate}
              onChange={(e) => setFilters((p) => ({ ...p, endDate: e.target.value }))}
            />
          </div>
          <div className={s.field}>
            <label>Category Filter</label>
            <select
              className={s.select}
              value={filters.category}
              onChange={(e) => setFilters((p) => ({ ...p, category: e.target.value }))}
            >
              <option value="ALL">All Categories</option>
              {uniqueCategories.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
          <button
            type="button"
            className={s.btnSecondary}
            onClick={() => setFilters({ startDate: "", endDate: "", category: "ALL" })}
          >
            Reset Range
          </button>
        </div>
      </div>

      {error && <div className={s.noticeError}>{error}</div>}
      {loading || !data ? (
        <div className={s.emptyState}>Computing financial analytics...</div>
      ) : (
        <>
          {/* Summary + Prediction KPIs */}
          <div className={s.kpiGrid}>
            <div className={s.kpiCard}>
              <div className={s.kpiLabel}>Period Income</div>
              <div className={s.kpiValue}>{formatCurrency(data.summary.totalIncome, currency)}</div>
            </div>
            <div className={s.kpiCard}>
              <div className={s.kpiLabel}>Period Expenses</div>
              <div className={s.kpiValue}>{formatCurrency(data.summary.totalExpenses, currency)}</div>
            </div>
            <div className={s.kpiCard}>
              <div className={s.kpiLabel}>Savings Rate</div>
              <div className={s.kpiValue}>{data.summary.savingsRatePct}%</div>
              <div className={s.kpiMeta}>Net: {formatCurrency(data.summary.netSavings, currency)}</div>
            </div>
            <div className={s.kpiCard}>
              <div className={s.kpiLabel}>
                <span>Predicted Next Month</span>
                <TrendingUp size={15} />
              </div>
              <div className={s.kpiValue}>
                {formatCurrency(data.summary.predictedNextMonthExpense, currency)}
              </div>
              <div className={s.kpiMeta}>Weighted moving average</div>
            </div>
          </div>

          {/* 1 & 2: Income vs Expenses + Monthly Cash Flow */}
          <div className={s.gridTwoEqual}>
            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Income vs Expenses Trend</h3>
              </div>
              <div style={{ width: "100%", height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#000" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#000" }} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Legend />
                    <Bar dataKey="income" name="Income" fill="#000000" />
                    <Bar dataKey="expense" name="Expenses" fill="#888888" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Monthly Cash Flow & Savings Rate</h3>
              </div>
              <div style={{ width: "100%", height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthlySeries}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#000" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#000" }} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Legend />
                    <Line type="monotone" dataKey="cashFlow" name="Net Cash Flow" stroke="#000000" strokeWidth={2.5} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 3 & 9: Category Distribution + Recurring vs Non-Recurring */}
          <div className={s.gridTwoEqual}>
            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Category-Wise Expense Distribution</h3>
              </div>
              {data.categoryDistribution.length === 0 ? (
                <div className={s.emptyState}>No expense categories recorded in this period.</div>
              ) : (
                <div style={{ width: "100%", height: 260 }}>
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie
                        data={data.categoryDistribution}
                        dataKey="amount"
                        nameKey="category"
                        cx="50%"
                        cy="50%"
                        outerRadius={90}
                        label={({ category, sharePct }) => `${category} (${sharePct}%)`}
                      >
                        {data.categoryDistribution.map((_, idx) => (
                          <Cell key={idx} fill={MONO_PALETTE[idx % MONO_PALETTE.length]} />
                        ))}
                      </Pie>
                      <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    </PieChart>
                  </ResponsiveContainer>
                </div>
              )}
            </div>

            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Recurring vs Non-Recurring Expenses</h3>
              </div>
              <div style={{ width: "100%", height: 260 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.recurringSplit}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis dataKey="name" tick={{ fontSize: 12, fill: "#000" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#000" }} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Bar dataKey="value" name="Spend" fill="#000000" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 4 & 5: Daily Spending + Weekly Pattern */}
          <div className={s.gridTwoEqual}>
            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Daily Spending Trend</h3>
              </div>
              <div style={{ width: "100%", height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.dailySpending}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#000" }} />
                    <YAxis tick={{ fontSize: 11, fill: "#000" }} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Area type="monotone" dataKey="amount" name="Spend" stroke="#000000" fill="#d4d4d4" />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Weekly Day-of-Week Pattern</h3>
              </div>
              <div style={{ width: "100%", height: 240 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.weeklyPattern}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                    <XAxis dataKey="day" tick={{ fontSize: 12, fill: "#000" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#000" }} />
                    <Tooltip formatter={(v) => formatCurrency(v, currency)} />
                    <Bar dataKey="amount" name="Total Spend" fill="#2b2b2b" />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          {/* 10, 11, 13: Top Categories, Top Merchants & Anomalies */}
          <div className={s.gridTwoEqual}>
            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Top Merchants</h3>
              </div>
              {data.topMerchants.length === 0 ? (
                <div className={s.emptyState}>No merchant data yet.</div>
              ) : (
                <div className={s.tableWrap}>
                  <table className={s.table}>
                    <thead>
                      <tr>
                        <th>Merchant</th>
                        <th>Txns</th>
                        <th>Total Spend</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.topMerchants.map((m) => (
                        <tr key={m.merchant}>
                          <td><strong>{m.merchant}</strong></td>
                          <td>{m.transactions}</td>
                          <td>{formatCurrency(m.amount, currency)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className={s.panel}>
              <div className={s.panelHeader}>
                <h3 className={s.panelTitle}>Expense Anomalies & Spikes</h3>
              </div>
              {data.anomalies.length === 0 ? (
                <div className={s.emptyState}>No unusual spending spikes detected (requires 3+ category history).</div>
              ) : (
                <div style={{ display: "flex", flexDirection: "column", gap: "0.6rem" }}>
                  {data.anomalies.map((a) => (
                    <div
                      key={a._id}
                      style={{
                        border: "2px solid #991b1b",
                        background: "#fef2f2",
                        padding: "0.65rem 0.85rem",
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        gap: "0.5rem",
                      }}
                    >
                      <div>
                        <strong style={{ display: "flex", alignItems: "center", gap: 4 }}>
                          <AlertTriangle size={14} /> {a.title}
                        </strong>
                        <div style={{ fontSize: "0.75rem", color: "#555" }}>
                          {a.categoryName} · {formatShortDate(a.dateStr)} · {a.multiplier}x avg (
                          {formatCurrency(a.categoryAverage, currency)})
                        </div>
                      </div>
                      <strong>{formatCurrency(a.amount, currency)}</strong>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
