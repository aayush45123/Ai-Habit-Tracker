import { z } from "zod";
import AIReport from "../../models/ai/AIReport.js";
import ScheduleEvent from "../../models/ScheduleEvent.js";
import { completeWithGroq, extractAndParseJSON } from "../../utils/aiClient.js";
import { buildPersonalGrowthContext } from "./crossDomainContext.service.js";
import { getTodayIST } from "../../utils/getTodayIST.js";

function getISOWeekKey(dateStr = getTodayIST()) {
  const d = new Date(`${dateStr}T12:00:00Z`);
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d - yearStart) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, "0")}`;
}

const growthReportSchema = z.object({
  overallSummary: z.string(),
  majorAchievements: z.array(z.string()),
  areasRequiringImprovement: z.array(z.string()),
  consistencyAnalysis: z.string(),
  productivityAnalysis: z.string(),
  goalProgress: z.string(),
  actionableRecommendations: z.array(z.string()),
  nextWeekTargets: z.array(z.string()),
});

const weeklyReviewSchema = z.object({
  summary: z.string(),
  weekOverWeekComparison: z.string(),
  achievements: z.array(z.string()),
  improvementAreas: z.array(z.string()),
  nextWeekRecommendations: z.array(z.string()),
});

const fitnessIntelSchema = z.object({
  performanceSummary: z.string(),
  progressiveOverloadSuggestions: z.array(z.string()),
  muscleGroupCoverage: z.string(),
  recoveryRecommendations: z.array(z.string()),
  goalProgressAnalysis: z.string(),
  monthlyHighlights: z.array(z.string()),
});

const lifePlanSchema = z.object({
  planSummary: z.string(),
  milestones: z.array(z.object({ title: z.string(), targetWindow: z.string(), metric: z.string() })),
  suggestedTasks: z.array(
    z.object({
      title: z.string(),
      date: z.string(),
      startTime: z.string(),
      endTime: z.string(),
      category: z.string(),
      priority: z.enum(["low", "medium", "high"]),
    })
  ),
  scheduleAdjustments: z.array(z.string()),
  habitRecommendations: z.array(z.string()),
});

// ─── 1. AI PERSONAL LIFE COACH (DAILY) ────────────────────────────────────────

export async function getDailyLifeCoaching(userId, forceRefresh = false) {
  const today = getTodayIST();
  if (!forceRefresh) {
    const cached = await AIReport.findOne({
      userId,
      reportType: "life_coach_daily",
      periodKey: today,
    }).lean();
    if (cached) return { coaching: cached.data, cached: true, updatedAt: cached.createdAt };
  }

  const ctx = await buildPersonalGrowthContext(userId);
  let data = null;
  let modelUsed = "heuristic-fallback";
  let tokensUsed = 0;

  try {
    const res = await completeWithGroq({
      userId,
      requestType: "life_coach",
      jsonMode: true,
      temperature: 0.35,
      max_tokens: 900,
      messages: [
        {
          role: "system",
          content:
            "You are an elite AI Personal Life Coach. Analyze ONLY the provided user metrics across habits, focus, fitness, nutrition, finance, and goals. Never fabricate stats. Return valid JSON only.",
        },
        {
          role: "user",
          content: `User Metrics (JSON):\n${JSON.stringify(ctx)}\n\nReturn JSON:\n{\n  "dailyBrief": "2-3 sentence coaching brief",\n  "inconsistentHabits": ["habit and reason"],\n  "recurringObstacles": ["obstacle pattern"],\n  "todayPriorities": ["action 1", "action 2", "action 3"],\n  "nextWeekPlan": ["step 1", "step 2"]\n}`,
        },
      ],
    });
    data = extractAndParseJSON(res.content);
    modelUsed = res.model;
    tokensUsed = res.usage?.total_tokens || 0;
  } catch (err) {
    console.warn("[Life Coach] Fallback:", err.message);
  }

  if (!data || !data.dailyBrief) {
    const weak = [...ctx.habits.details]
      .filter((h) => h.rate7d !== null)
      .sort((a, b) => a.rate7d - b.rate7d)
      .slice(0, 2);
    data = {
      dailyBrief: `You have ${ctx.habits.activeCount} active habits (${ctx.habits.curWeekRatePct ?? 0}% 7-day completion) and ${ctx.productivity.focusMinutes7d} focus minutes this week.`,
      inconsistentHabits: weak.map((w) => `${w.title} (${w.rate7d}% over last 7 days)`),
      recurringObstacles:
        ctx.productivity.pendingTasks7d > ctx.productivity.completedTasks7d
          ? ["Pending tasks are outpacing completed tasks this week."]
          : ["Maintain evening check-ins to prevent late-week drop-offs."],
      todayPriorities: [
        weak[0] ? `Complete "${weak[0].title}" early today` : "Log your top 3 habits before evening",
        `Schedule at least one 25-minute deep focus block`,
      ],
      nextWeekPlan: ["Lock in fixed morning anchors for your lowest-consistency habit."],
    };
  }

  const saved = await AIReport.findOneAndUpdate(
    { userId, reportType: "life_coach_daily", periodKey: today },
    { $set: { title: `Daily Coaching (${today})`, data, modelUsed, tokensUsed } },
    { new: true, upsert: true }
  );

  return { coaching: saved.data, cached: false, updatedAt: saved.updatedAt, modelUsed };
}

// ─── 2. GROWTH INTELLIGENCE REPORT (8 SECTIONS) ───────────────────────────────

export async function generateGrowthIntelligenceReport(userId, forceRefresh = false) {
  const today = getTodayIST();
  const monthKey = today.slice(0, 7);

  if (!forceRefresh) {
    const cached = await AIReport.findOne({
      userId,
      reportType: "growth_intelligence",
      periodKey: today,
    }).lean();
    if (cached) return { report: cached.data, record: cached, cached: true };
  }

  const ctx = await buildPersonalGrowthContext(userId);
  let data = null;
  let modelUsed = "heuristic-fallback";
  let tokensUsed = 0;

  try {
    const res = await completeWithGroq({
      userId,
      requestType: "growth_report",
      jsonMode: true,
      temperature: 0.3,
      max_tokens: 1400,
      messages: [
        {
          role: "system",
          content: "You are a Personal Growth Intelligence Analyst. Cite only real metrics from the JSON. Output valid JSON only.",
        },
        {
          role: "user",
          content: `Context:\n${JSON.stringify(ctx)}\n\nReturn JSON:\n{\n  "overallSummary": "string",\n  "majorAchievements": ["string"],\n  "areasRequiringImprovement": ["string"],\n  "consistencyAnalysis": "string",\n  "productivityAnalysis": "string",\n  "goalProgress": "string",\n  "actionableRecommendations": ["string"],\n  "nextWeekTargets": ["string"]\n}`,
        },
      ],
    });
    data = extractAndParseJSON(res.content, null, growthReportSchema);
    modelUsed = res.model;
    tokensUsed = res.usage?.total_tokens || 0;
  } catch (err) {
    console.warn("[Growth Intelligence] Fallback:", err.message);
  }

  if (!data) {
    data = {
      overallSummary: `Tracking ${ctx.habits.activeCount} habits with ${ctx.habits.curWeekRatePct ?? 0}% 7-day completion and ${ctx.productivity.focusMinutes30d} total focus minutes over 30 days.`,
      majorAchievements: [
        `${ctx.productivity.completedTasks7d} planned tasks completed in the last 7 days.`,
        `${ctx.fitness.completedWorkouts30d} workouts completed in the last 30 days.`,
      ],
      areasRequiringImprovement: ["Reduce pending task carryover and stabilize weekend habit consistency."],
      consistencyAnalysis: `7-day habit consistency is ${ctx.habits.curWeekRatePct ?? 0}% vs ${ctx.habits.prevWeekRatePct ?? 0}% the prior week.`,
      productivityAnalysis: `${ctx.productivity.focusSessions7d} focus sessions (${ctx.productivity.focusMinutes7d} mins) logged this week.`,
      goalProgress:
        ctx.goals.length > 0
          ? `${ctx.goals.length} active tracked goals; top goal "${ctx.goals[0].title}" at ${ctx.goals[0].progressPct}%.`
          : "No long-term financial or milestone goals configured yet.",
      actionableRecommendations: ["Time-block your hardest habit before noon.", "Review unfinished tasks each evening."],
      nextWeekTargets: ["Achieve >= 80% weekly habit completion", "Complete at least 4 deep focus blocks"],
    };
  }

  const saved = await AIReport.findOneAndUpdate(
    { userId, reportType: "growth_intelligence", periodKey: today },
    { $set: { title: `Growth Intelligence (${monthKey})`, data, modelUsed, tokensUsed } },
    { new: true, upsert: true }
  );

  return { report: saved.data, record: saved, cached: false };
}

// ─── 3. AI WEEKLY REVIEW SYSTEM ──────────────────────────────────────────────

export async function generateWeeklyReview(userId, { isAuto = false, forceRefresh = false } = {}) {
  const weekKey = getISOWeekKey();
  if (!forceRefresh) {
    const existing = await AIReport.findOne({
      userId,
      reportType: "weekly_review",
      periodKey: weekKey,
    }).lean();
    if (existing) return { review: existing, cached: true };
  }

  const ctx = await buildPersonalGrowthContext(userId);
  let data = null;
  let modelUsed = "heuristic-fallback";
  let tokensUsed = 0;

  try {
    const res = await completeWithGroq({
      userId,
      requestType: "weekly_review",
      jsonMode: true,
      temperature: 0.3,
      max_tokens: 1100,
      messages: [
        {
          role: "system",
          content: "You are a Weekly Performance Reviewer. Output valid JSON only with 3 achievements, 3 improvement areas, and next-week recommendations.",
        },
        {
          role: "user",
          content: `Weekly Metrics:\n${JSON.stringify(ctx)}\n\nReturn JSON:\n{\n  "summary": "string",\n  "weekOverWeekComparison": "string",\n  "achievements": ["1", "2", "3"],\n  "improvementAreas": ["1", "2", "3"],\n  "nextWeekRecommendations": ["rec 1", "rec 2", "rec 3"]\n}`,
        },
      ],
    });
    data = extractAndParseJSON(res.content, null, weeklyReviewSchema);
    modelUsed = res.model;
    tokensUsed = res.usage?.total_tokens || 0;
  } catch (err) {
    console.warn("[Weekly Review] Fallback:", err.message);
  }

  if (!data) {
    data = {
      summary: `Weekly review for ${weekKey}: ${ctx.habits.curWeekRatePct ?? 0}% habit rate, ${ctx.productivity.completedTasks7d} tasks done, ${ctx.productivity.focusMinutes7d} focus mins.`,
      weekOverWeekComparison: `Habit rate moved from ${ctx.habits.prevWeekRatePct ?? 0}% last week to ${ctx.habits.curWeekRatePct ?? 0}% this week.`,
      achievements: [
        `Completed ${ctx.productivity.completedTasks7d} scheduled tasks`,
        `Logged ${ctx.productivity.focusMinutes7d} minutes of deep focus`,
        `Completed ${ctx.fitness.completedWorkouts30d} workouts in the 30-day window`,
      ],
      improvementAreas: [
        "Address pending task backlog before adding new items",
        "Strengthen lowest-performing habit with a cue",
        "Protect recovery and sleep consistency",
      ],
      nextWeekRecommendations: [
        "Set a realistic daily task cap of 4 priority items",
        "Review your weekly schedule every Sunday evening",
      ],
    };
  }

  const saved = await AIReport.findOneAndUpdate(
    { userId, reportType: "weekly_review", periodKey: weekKey },
    {
      $set: {
        title: `Weekly Review — ${weekKey}`,
        data,
        modelUsed,
        tokensUsed,
        isAutoGenerated: Boolean(isAuto),
      },
    },
    { new: true, upsert: true }
  );

  return { review: saved, cached: false };
}

export async function listWeeklyReviews(userId, { page = 1, limit = 10 } = {}) {
  const p = Math.max(1, Number(page) || 1);
  const l = Math.min(30, Math.max(1, Number(limit) || 10));
  const [items, total] = await Promise.all([
    AIReport.find({ userId, reportType: "weekly_review" })
      .sort({ createdAt: -1 })
      .skip((p - 1) * l)
      .limit(l)
      .lean(),
    AIReport.countDocuments({ userId, reportType: "weekly_review" }),
  ]);
  return { items, pagination: { page: p, limit: l, total, totalPages: Math.max(1, Math.ceil(total / l)) } };
}

// ─── 4. AI FITNESS INTELLIGENCE ───────────────────────────────────────────────

export async function generateFitnessIntelligence(userId, forceRefresh = false) {
  const monthKey = getTodayIST().slice(0, 7);
  if (!forceRefresh) {
    const existing = await AIReport.findOne({
      userId,
      reportType: "fitness_monthly",
      periodKey: monthKey,
    }).lean();
    if (existing) return { report: existing.data, cached: true, updatedAt: existing.createdAt };
  }

  const ctx = await buildPersonalGrowthContext(userId);
  let data = null;
  let modelUsed = "heuristic-fallback";
  let tokensUsed = 0;

  try {
    const res = await completeWithGroq({
      userId,
      requestType: "fitness_intelligence",
      jsonMode: true,
      temperature: 0.3,
      max_tokens: 1200,
      messages: [
        {
          role: "system",
          content:
            "You are an Evidence-Based Strength & Conditioning Analyst. Provide informational training and recovery analysis from the user's real logs. Never prescribe medical treatment and never claim to auto-modify their plan. Output valid JSON only.",
        },
        {
          role: "user",
          content: `Fitness Context:\n${JSON.stringify(ctx.fitness)}\n\nReturn JSON:\n{\n  "performanceSummary": "string",\n  "progressiveOverloadSuggestions": ["string"],\n  "muscleGroupCoverage": "string",\n  "recoveryRecommendations": ["string"],\n  "goalProgressAnalysis": "string",\n  "monthlyHighlights": ["string"]\n}`,
        },
      ],
    });
    data = extractAndParseJSON(res.content, null, fitnessIntelSchema);
    modelUsed = res.model;
    tokensUsed = res.usage?.total_tokens || 0;
  } catch (err) {
    console.warn("[Fitness AI] Fallback:", err.message);
  }

  if (!data) {
    data = {
      performanceSummary: `${ctx.fitness.completedWorkouts30d} of ${ctx.fitness.workoutsLogged30d} logged sessions completed (avg ${ctx.fitness.avgCompletionPct ?? 0}%).`,
      progressiveOverloadSuggestions: [
        "Increase working weight by 2.5–5% or add 1–2 reps on compound lifts once you complete all target sets cleanly.",
      ],
      muscleGroupCoverage: Object.keys(ctx.fitness.weeklySplitFocus).length
        ? `Active split covers: ${Object.keys(ctx.fitness.weeklySplitFocus).join(", ")}.`
        : "No active workout timetable configured yet.",
      recoveryRecommendations: [
        "Keep at least 1–2 dedicated rest or active-mobility days per week.",
        "Prioritize 7–8 hours of sleep after high-volume lower-body sessions.",
      ],
      goalProgressAnalysis: ctx.fitness.timetableGoal
        ? `Training aligned toward ${ctx.fitness.timetableGoal.replace("_", " ")} (${ctx.fitness.timetableLevel || "intermediate"}).`
        : "Create a workout timetable to track goal alignment.",
      monthlyHighlights: [`Logged ${ctx.fitness.workoutsLogged30d} total training checkpoints in the past 30 days.`],
    };
  }

  const saved = await AIReport.findOneAndUpdate(
    { userId, reportType: "fitness_monthly", periodKey: monthKey },
    { $set: { title: `Monthly Fitness Intelligence (${monthKey})`, data, modelUsed, tokensUsed } },
    { new: true, upsert: true }
  );

  return { report: saved.data, cached: false, updatedAt: saved.updatedAt };
}

// ─── 5. AI LIFE PLANNER (SUGGESTION-FIRST, NEVER AUTO-OVERWRITES) ─────────────

export async function generateLifePlan(userId, { goal, timeframeDays = 7, dailyMinutes = 60 }) {
  const ctx = await buildPersonalGrowthContext(userId);
  const today = getTodayIST();

  let plan = null;
  try {
    const res = await completeWithGroq({
      userId,
      requestType: "life_planner",
      jsonMode: true,
      temperature: 0.35,
      max_tokens: 1300,
      messages: [
        {
          role: "system",
          content:
            "You are an AI Life Planner. Convert the user's goal into realistic milestones and concrete daily tasks starting from today's date, avoiding overloaded days. Output valid JSON only.",
        },
        {
          role: "user",
          content: `Today: ${today}\nGoal: ${goal}\nTimeframe Days: ${timeframeDays}\nDaily Budget (mins): ${dailyMinutes}\nCurrent Context:\n${JSON.stringify({
            habits: ctx.habits,
            productivity: ctx.productivity,
          })}\n\nReturn JSON:\n{\n  "planSummary": "string",\n  "milestones": [{"title":"string","targetWindow":"string","metric":"string"}],\n  "suggestedTasks": [{"title":"string","date":"YYYY-MM-DD","startTime":"HH:MM","endTime":"HH:MM","category":"work|study|fitness|habit|personal|other","priority":"low|medium|high"}],\n  "scheduleAdjustments": ["string"],\n  "habitRecommendations": ["string"]\n}`,
        },
      ],
    });
    plan = extractAndParseJSON(res.content, null, lifePlanSchema);
  } catch (err) {
    console.warn("[Life Planner] Fallback:", err.message);
  }

  if (!plan) {
    plan = {
      planSummary: `Structured ${timeframeDays}-day execution plan for "${goal}" at ${dailyMinutes} mins/day.`,
      milestones: [
        { title: "Phase 1 Foundation", targetWindow: "Days 1-3", metric: "Complete 3 focused sessions" },
        { title: "Phase 2 Momentum", targetWindow: `Days 4-${timeframeDays}`, metric: "Review and refine output" },
      ],
      suggestedTasks: [
        {
          title: `${goal} — Kickoff Block`,
          date: today,
          startTime: "09:00",
          endTime: "10:00",
          category: "study",
          priority: "high",
        },
      ],
      scheduleAdjustments:
        ctx.productivity.overloadedUpcomingDays.length > 0
          ? [`Detected heavy schedule on ${ctx.productivity.overloadedUpcomingDays.map((d) => d.date).join(", ")}.`]
          : ["Schedule has room for a dedicated daily 60-minute block."],
      habitRecommendations: ["Pair this goal block with an existing morning or evening habit."],
    };
  }

  return { plan, overloadedDays: ctx.productivity.overloadedUpcomingDays };
}

export async function applyLifePlanTasks(userId, tasks = []) {
  const created = [];
  const toMinutes = (hhmm) => {
    const [h, m] = String(hhmm || "09:00").split(":").map(Number);
    return (h || 9) * 60 + (m || 0);
  };

  for (const t of tasks.slice(0, 14)) {
    const startMins = toMinutes(t.startTime);
    const endMins = Math.max(startMins + 15, toMinutes(t.endTime));
    const doc = await ScheduleEvent.create({
      userId,
      title: String(t.title || "Planned Task").slice(0, 120),
      date: t.date,
      startTime: t.startTime || "09:00",
      endTime: t.endTime || "10:00",
      startMinutes: startMins,
      endMinutes: endMins,
      category: ["work", "study", "fitness", "habit", "personal", "other"].includes(t.category)
        ? t.category
        : "other",
      priority: ["low", "medium", "high"].includes(t.priority) ? t.priority : "medium",
      status: "pending",
      isTask: true,
      entityType: "task",
      plannedDurationMinutes: endMins - startMins,
    });
    created.push(doc);
  }
  return created;
}
