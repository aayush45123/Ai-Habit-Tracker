import React from "react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
} from "recharts";
import {
  Wallet,
  TrendingUp,
  TrendingDown,
  PiggyBank,
  ShieldCheck,
  AlertTriangle,
  CalendarClock,
  ArrowUpRight,
  ArrowDownRight,
} from "lucide-react";
import { formatCurrency, formatShortDate } from "../financeUtils";
import s from "../FinancePage.module.css";

export default function OverviewTab({ overview, currency, onNavigateTab, onOpenAddModal }) {
  if (!overview) {
    return <div className={s.emptyState}>Loading financial overview...</div>;
  }

  const { kpis, healthScore, monthlyTrends, budgets, upcomingRecurring, goalsProgress, recentTransactions } =
    overview;

  const momBadge = (val, invertGood = false) => {
    const positive = val >= 0;
    const label = `${positive ? "+" : ""}${val}% vs last mo`;
    return (
      <span className={s.kpiMeta} style={{ display: "inline-flex", alignItems: "center", gap: 4 }}>
        {positive ? <ArrowUpRight size={14} /> : <ArrowDownRight size={14} />}
        {label}
      </span>
    );
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
      {/* Top KPI Row */}
      <div className={s.kpiGrid}>
        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>
            <span>Total Balance</span>
            <Wallet size={16} />
          </div>
          <div className={s.kpiValue}>{formatCurrency(kpis.totalBalance, currency)}</div>
          <div className={s.kpiMeta}>Net Cash Flow: {formatCurrency(kpis.netCashFlow, currency)}</div>
        </div>

        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>
            <span>Monthly Income</span>
            <TrendingUp size={16} />
          </div>
          <div className={s.kpiValue}>{formatCurrency(kpis.totalIncome, currency)}</div>
          {momBadge(kpis.momChanges.incomePct)}
        </div>

        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>
            <span>Monthly Expenses</span>
            <TrendingDown size={16} />
          </div>
          <div className={s.kpiValue}>{formatCurrency(kpis.totalExpenses, currency)}</div>
          {momBadge(kpis.momChanges.expensePct, true)}
        </div>

        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>
            <span>Monthly Savings</span>
            <PiggyBank size={16} />
          </div>
          <div className={s.kpiValue}>{formatCurrency(kpis.savingsAmount, currency)}</div>
          <div className={s.kpiMeta}>Savings Rate: {kpis.savingsRatePct}%</div>
        </div>

        <div className={s.kpiCard}>
          <div className={s.kpiLabel}>
            <span>Financial Health</span>
            <ShieldCheck size={16} />
          </div>
          <div className={s.kpiValue}>{healthScore.score} / 100</div>
          <div className={s.kpiMeta}>
            {healthScore.grade} · Budget Util: {kpis.budgetUtilizationPct}%
          </div>
        </div>
      </div>

      {/* Main Chart + Budgets / Health Breakdown */}
      <div className={s.twoCol}>
        <div className={s.panel}>
          <div className={s.panelHeader}>
            <h3 className={s.panelTitle}>Income vs Expenses (6 Months)</h3>
            <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => onNavigateTab("analytics")}>
              Deep Analytics
            </button>
          </div>
          <div style={{ width: "100%", height: 280 }}>
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyTrends} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e0e0e0" />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: "#000" }} />
                <YAxis tick={{ fontSize: 12, fill: "#000" }} />
                <Tooltip
                  formatter={(value) => formatCurrency(value, currency)}
                  contentStyle={{ border: "2px solid #000", borderRadius: 0, background: "#fff" }}
                />
                <Legend />
                <Bar dataKey="income" name="Income" fill="#000000" />
                <Bar dataKey="expense" name="Expenses" fill="#888888" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className={s.panel}>
          <div className={s.panelHeader}>
            <h3 className={s.panelTitle}>Budget Utilization</h3>
            <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => onNavigateTab("budgets")}>
              Manage Budgets
            </button>
          </div>
          {budgets.length === 0 ? (
            <div className={s.emptyState}>
              No budgets configured yet. Set category or monthly budgets to track velocity.
            </div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.85rem" }}>
              {budgets.slice(0, 4).map((b) => (
                <div key={b._id} style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.82rem", fontWeight: 700 }}>
                    <span>
                      {b.name} ({b.categoryName})
                    </span>
                    <span>
                      {formatCurrency(b.spent, currency)} / {formatCurrency(b.effectiveLimit, currency)} ({b.utilizationPct}%)
                    </span>
                  </div>
                  <div className={s.progressTrack}>
                    <div
                      className={`${s.progressFill} ${b.isOverrun ? s.progressOver : b.isWarning ? s.progressWarn : ""}`}
                      style={{ width: `${Math.min(100, b.utilizationPct)}%` }}
                    />
                  </div>
                  {(b.isOverrun || b.isProjectedOverrun) && (
                    <span className={`${s.badge} ${b.isOverrun ? s.badgeDanger : s.badgeWarn}`}>
                      <AlertTriangle size={12} />
                      {b.isOverrun
                        ? "Budget Exceeded"
                        : `Projected ${formatCurrency(b.projectedSpend, currency)}`}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Upcoming Recurring + Goals + Recent Transactions */}
      <div className={s.gridTwoEqual}>
        <div className={s.panel}>
          <div className={s.panelHeader}>
            <h3 className={s.panelTitle}>Upcoming Recurring (14 Days)</h3>
            <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => onNavigateTab("recurring")}>
              View All
            </button>
          </div>
          {upcomingRecurring.length === 0 ? (
            <div className={s.emptyState}>No recurring payments due in the next 14 days.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.65rem" }}>
              {upcomingRecurring.map((r) => (
                <div
                  key={r._id}
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    padding: "0.6rem 0.75rem",
                    border: "1.5px solid #000",
                    background: "#fafafa",
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 800, fontSize: "0.86rem" }}>{r.title}</div>
                    <div style={{ fontSize: "0.75rem", color: "#555", display: "flex", alignItems: "center", gap: 4 }}>
                      <CalendarClock size={12} />
                      Due {formatShortDate(r.nextDueDate)} · {r.frequency}
                    </div>
                  </div>
                  <strong>{formatCurrency(r.amount, currency)}</strong>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className={s.panel}>
          <div className={s.panelHeader}>
            <h3 className={s.panelTitle}>Financial Goals Progress</h3>
            <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => onNavigateTab("goals")}>
              Manage Goals
            </button>
          </div>
          {goalsProgress.length === 0 ? (
            <div className={s.emptyState}>No financial goals yet. Create an emergency fund or savings target.</div>
          ) : (
            <div style={{ display: "flex", flexDirection: "column", gap: "0.8rem" }}>
              {goalsProgress.map((g) => (
                <div key={g._id} style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", fontSize: "0.83rem", fontWeight: 700 }}>
                    <span>{g.title}</span>
                    <span>{g.completionPct}%</span>
                  </div>
                  <div className={s.progressTrack}>
                    <div className={s.progressFill} style={{ width: `${g.completionPct}%` }} />
                  </div>
                  <div style={{ fontSize: "0.74rem", color: "#555" }}>
                    {formatCurrency(g.currentAmount, currency)} of {formatCurrency(g.targetAmount, currency)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Transactions */}
      <div className={s.panel}>
        <div className={s.panelHeader}>
          <h3 className={s.panelTitle}>Recent Transactions</h3>
          <div style={{ display: "flex", gap: "0.5rem" }}>
            <button type="button" className={`${s.btnSecondary} ${s.btnSmall}`} onClick={() => onNavigateTab("transactions")}>
              Full Ledger
            </button>
            <button type="button" className={`${s.btnPrimary} ${s.btnSmall}`} onClick={onOpenAddModal}>
              + Record Transaction
            </button>
          </div>
        </div>
        {recentTransactions.length === 0 ? (
          <div className={s.emptyState}>No transactions recorded yet. Click "+ Record Transaction" to begin.</div>
        ) : (
          <div className={s.tableWrap}>
            <table className={s.table}>
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Title</th>
                  <th>Category</th>
                  <th>Method</th>
                  <th>Type</th>
                  <th>Amount</th>
                </tr>
              </thead>
              <tbody>
                {recentTransactions.map((t) => (
                  <tr key={t._id}>
                    <td>{formatShortDate(t.dateStr)}</td>
                    <td>
                      <strong>{t.title}</strong>
                      {t.merchant ? <div style={{ fontSize: "0.74rem", color: "#555" }}>{t.merchant}</div> : null}
                    </td>
                    <td>{t.categoryName}</td>
                    <td style={{ textTransform: "uppercase", fontSize: "0.75rem" }}>{t.paymentMethod}</td>
                    <td>
                      <span className={`${s.badge} ${t.type === "income" ? s.badgeDark : ""}`}>{t.type}</span>
                    </td>
                    <td>
                      <strong>
                        {t.type === "income" ? "+" : "-"}
                        {formatCurrency(t.amount, currency)}
                      </strong>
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
