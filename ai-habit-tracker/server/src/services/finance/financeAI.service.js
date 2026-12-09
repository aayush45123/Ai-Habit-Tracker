import { completeWithGroq, extractAndParseJSON } from "../../utils/aiClient.js";
import FinanceInsight from "../../models/finance/FinanceInsight.js";
import FinanceSettings from "../../models/finance/FinanceSettings.js";
import { buildFinancialOverview, buildFinancialAnalytics } from "./financeAnalytics.service.js";
import { getTodayIST } from "../../utils/getTodayIST.js";

/**
 * Builds an anonymized, aggregated financial context object for Groq AI.
 * Never sends bank account names, card info, receipts, or raw PII.
 */
export async function buildSafeFinancialAIContext(userId) {
  const today = getTodayIST();
  const [overview, analytics, settings] = await Promise.all([
    buildFinancialOverview(userId, today),
    buildFinancialAnalytics(userId),
    FinanceSettings.findOne({ userId }).lean(),
  ]);

  return {
    currency: settings?.currency || "INR",
    asOfDate: today,
    monthlyOverview: overview.kpis,
    healthScore: overview.healthScore,
    monthlyTrends: overview.monthlyTrends,
    topSpendingCategories: analytics.highestCategories,
    topMerchants: analytics.topMerchants.slice(0, 5),
    budgets: overview.budgets.map((b) => ({
      name: b.name,
      category: b.categoryName,
      limit: b.effectiveLimit,
      spent: b.spent,
      utilizationPct: b.utilizationPct,
      projectedSpend: b.projectedSpend,
      status: b.status,
    })),
    recurringVsVariable: analytics.recurringSplit,
    anomalies: analytics.anomalies.slice(0, 5),
    predictedNextMonthExpense: analytics.summary.predictedNextMonthExpense,
    goals: overview.goalsProgress,
  };
}

/**
 * Generates and persists a structured Monthly Financial Intelligence Report.
 */
export async function generateMonthlyFinancialReport(userId) {
  const context = await buildSafeFinancialAIContext(userId);
  const periodKey = context.asOfDate.slice(0, 7);

  const prompt = `You are a sharp, practical Personal Financial Analyst.
Analyze the authenticated user's aggregated financial metrics below and return ONLY valid JSON matching the exact schema.
Never fabricate numbers. If data is 0 or empty, acknowledge that tracking is just starting and give practical setup advice.

Aggregated Financial Data (JSON):
${JSON.stringify(context)}

Return ONLY valid JSON:
{
  "executiveSummary": "2-3 sentence summary using exact figures from the data",
  "unusualSpending": ["bullet string 1", "bullet string 2"],
  "reductionOpportunities": [
    { "area": "category or habit", "estimatedMonthlySavings": "string", "action": "concrete step" }
  ],
  "budgetOptimizations": ["recommendation 1", "recommendation 2"],
  "savingsAndGoalAdvice": ["advice 1", "advice 2"]
}`;

  let parsed = null;
  try {
    const { content } = await completeWithGroq({
      userId,
      requestType: "finance_intelligence",
      messages: [
        { role: "system", content: "You are a financial intelligence engine. Output valid JSON only." },
        { role: "user", content: prompt },
      ],
      temperature: 0.25,
      max_tokens: 1200,
      jsonMode: true,
    });
    parsed = extractAndParseJSON(content);
  } catch (err) {
    console.warn("[Finance AI] Groq report generation fallback:", err.message);
  }

  if (!parsed || !parsed.executiveSummary) {
    const topCat = context.topSpendingCategories[0];
    parsed = {
      executiveSummary:
        context.monthlyOverview.totalExpenses > 0 || context.monthlyOverview.totalIncome > 0
          ? `This month your income is ${context.currency} ${context.monthlyOverview.totalIncome} and expenses are ${context.currency} ${context.monthlyOverview.totalExpenses} (savings rate ${context.monthlyOverview.savingsRatePct}%).${topCat ? ` Highest spending category is ${topCat.category} at ${context.currency} ${topCat.amount}.` : ""}`
          : "No completed transactions recorded yet this month. Add your income and daily expenses to unlock personalized financial intelligence.",
      unusualSpending:
        context.anomalies.length > 0
          ? context.anomalies.map(
              (a) => `${a.title} (${a.categoryName}): ${context.currency} ${a.amount} (${a.multiplier}x your average)`
            )
          : ["No unusual spending spikes detected in the current period."],
      reductionOpportunities: topCat
        ? [
            {
              area: topCat.category,
              estimatedMonthlySavings: `${context.currency} ${Math.round(topCat.amount * 0.15)}`,
              action: `Trimming ${topCat.category} by 15% would directly boost monthly net savings.`,
            },
          ]
        : [],
      budgetOptimizations:
        context.budgets.filter((b) => b.isOverrun || b.isProjectedOverrun).length > 0
          ? context.budgets
              .filter((b) => b.isOverrun || b.isProjectedOverrun)
              .map((b) => `${b.name} is at ${b.utilizationPct}% utilization — tighten discretionary spend here.`)
          : ["Set monthly category budgets on your top 3 spending areas to track velocity."],
      savingsAndGoalAdvice: [
        `Projected next-month expense baseline is ${context.currency} ${context.predictedNextMonthExpense}.`,
        "Automate a fixed transfer toward your primary financial goal right after payday.",
      ],
    };
  }

  const saved = await FinanceInsight.create({
    userId,
    kind: "monthly_report",
    periodKey,
    reportData: parsed,
  });

  return { report: parsed, record: saved, contextSnapshot: context };
}

/**
 * Answers a natural-language question about the user's real financial data.
 */
export async function answerFinancialQuestion(userId, question) {
  const context = await buildSafeFinancialAIContext(userId);

  let answer = "";
  try {
    const { content } = await completeWithGroq({
      userId,
      requestType: "finance_intelligence",
      messages: [
        {
          role: "system",
          content:
            "You are a precise Personal Financial Assistant. Answer the user's question using ONLY the aggregated user financial data provided below. Always cite exact numbers and currency from the data. Never invent transactions or balances. Format your answer in clean natural prose and simple bullet points (- ). Never output code syntax, slashes (//), trailing semicolons (;), or markdown tables.\n\nFinancial Context (JSON):\n" +
            JSON.stringify(context),
        },
        { role: "user", content: question },
      ],
      temperature: 0.3,
      max_tokens: 700,
    });
    answer = content;
  } catch (err) {
    console.warn("[Finance AI] Groq Q&A fallback:", err.message);
    const topCat = context.topSpendingCategories[0];
    answer = topCat
      ? `Based on your tracked data (${context.currency}), your total expenses this month are ${context.monthlyOverview.totalExpenses} against income of ${context.monthlyOverview.totalIncome}. Your highest spending category is ${topCat.category} at ${topCat.amount} (${topCat.sharePct}% of expenses), and your predicted expenditure for next month is ${context.predictedNextMonthExpense}.`
      : "I cannot reach the AI model right now, and there are not enough tracked transactions yet to compute category insights.";
  }

  const saved = await FinanceInsight.create({
    userId,
    kind: "qa",
    question,
    answer,
    periodKey: context.asOfDate.slice(0, 7),
  });

  return saved;
}
