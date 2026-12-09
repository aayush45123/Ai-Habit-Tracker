import Habit from "../../models/Habit.js";
import HabitLog from "../../models/HabitLog.js";
import ScheduleEvent from "../../models/ScheduleEvent.js";
import Timetable from "../../models/Timetable.js";
import WorkoutLog from "../../models/WorkoutLog.js";
import CalorieProfile from "../../models/CalorieProfile.js";
import FoodLog from "../../models/FoodLog.js";
import FocusLog from "../../models/FocusLog.js";
import JournalEntry from "../../models/JournalEntry.js";
import FinanceGoal from "../../models/finance/FinanceGoal.js";
import { buildFinancialOverview } from "../finance/financeAnalytics.service.js";
import { getTodayIST, getDaysAgoIST, normalizeDateIST } from "../../utils/getTodayIST.js";

function avg(arr, key) {
  const vals = arr.map((x) => Number(x[key])).filter(Number.isFinite);
  if (!vals.length) return null;
  return Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10;
}

/**
 * Builds a strictly user-scoped, aggregated Personal Growth OS context
 * across Habits, Schedule/Tasks, Fitness, Nutrition, Finance, Focus, Journal, and Goals.
 * Never fabricates missing metrics and never exposes raw PII/credentials.
 */
export async function buildPersonalGrowthContext(userId) {
  const today = getTodayIST();
  const start7 = getDaysAgoIST(7);
  const start14 = getDaysAgoIST(14);
  const start30 = getDaysAgoIST(30);

  const [
    habits,
    habitLogs,
    scheduleEvents,
    timetable,
    workoutLogs,
    calorieProfile,
    foodLogs,
    focusLogs,
    journalEntries,
    financeGoals,
    financeOverview,
  ] = await Promise.all([
    Habit.find({ userId, isArchived: { $ne: true }, isDeleted: { $ne: true } })
      .select("title category frequency streak longestStreak")
      .limit(50)
      .lean(),
    HabitLog.find({
      userId,
      date: { $gte: new Date(`${start30}T00:00:00.000Z`) },
    })
      .select("habitId habitTitle status date")
      .sort({ date: -1 })
      .limit(800)
      .lean(),
    ScheduleEvent.find({
      userId,
      date: { $gte: start14 },
      status: { $ne: "cancelled" },
    })
      .select("title date startTime endTime category priority status isTask plannedDurationMinutes")
      .sort({ date: -1 })
      .limit(150)
      .lean(),
    Timetable.findOne({ userId, isActive: { $ne: false } })
      .sort({ updatedAt: -1 })
      .select("name category goal level weeklySchedule")
      .lean(),
    WorkoutLog.find({ userId, date: { $gte: start30 } })
      .select("date scheduledDay focusArea status completionPercentage actualDuration totalExercises completedExercises")
      .sort({ date: -1 })
      .limit(45)
      .lean(),
    CalorieProfile.findOne({ userId }).select("goal activityLevel dailyGoal").lean(),
    FoodLog.find({ userId, date: { $gte: start7 } }).select("calories protein carbs fat date").lean(),
    FocusLog.find({ userId, date: { $gte: start30 }, status: "completed", sessionType: "focus" })
      .select("date durationMin")
      .lean(),
    JournalEntry.find({ userId, date: { $gte: start14 } })
      .select("date moodScore energyLevel stressLevel sleepHours productivityHours")
      .sort({ date: -1 })
      .limit(14)
      .lean(),
    FinanceGoal.find({ userId }).select("title category targetAmount currentAmount targetDate status").lean(),
    buildFinancialOverview(userId, today).catch(() => null),
  ]);

  // 1. Habits (curWeek vs prevWeek)
  let curWeekDone = 0;
  let curWeekTotal = 0;
  let prevWeekDone = 0;
  let prevWeekTotal = 0;

  const habitStats = habits.map((h) => {
    const logs = habitLogs.filter((l) => String(l.habitId) === String(h._id));
    const done30 = logs.filter((l) => l.status === "done").length;
    const logs7 = logs.filter((l) => normalizeDateIST(l.date) >= start7);
    const done7 = logs7.filter((l) => l.status === "done").length;
    const logsPrev7 = logs.filter((l) => {
      const ds = normalizeDateIST(l.date);
      return ds >= start14 && ds < start7;
    });
    const donePrev7 = logsPrev7.filter((l) => l.status === "done").length;

    curWeekDone += done7;
    curWeekTotal += logs7.length;
    prevWeekDone += donePrev7;
    prevWeekTotal += logsPrev7.length;

    return {
      title: h.title,
      category: h.category || "General",
      streak: h.streak || 0,
      longestStreak: h.longestStreak || 0,
      rate30d: logs.length ? Math.round((done30 / logs.length) * 100) : null,
      rate7d: logs7.length ? Math.round((done7 / logs7.length) * 100) : null,
    };
  });

  const curWeekHabitRate = curWeekTotal > 0 ? Math.round((curWeekDone / curWeekTotal) * 100) : null;
  const prevWeekHabitRate = prevWeekTotal > 0 ? Math.round((prevWeekDone / prevWeekTotal) * 100) : null;

  // 2. Schedule & Tasks
  const recent7Events = scheduleEvents.filter((e) => e.date >= start7 && e.date <= today);
  const completedTasks7d = recent7Events.filter((e) => e.isTask && e.status === "completed").length;
  const pendingTasks7d = recent7Events.filter((e) => e.isTask && e.status !== "completed").length;
  const eventsByDate = scheduleEvents.reduce((acc, e) => {
    acc[e.date] = (acc[e.date] || 0) + 1;
    return acc;
  }, {});
  const overloadedDays = Object.entries(eventsByDate)
    .filter(([d, count]) => d >= today && count >= 6)
    .map(([d, count]) => ({ date: d, items: count }));

  // 3. Fitness
  const muscleDistribution = {};
  if (timetable?.weeklySchedule) {
    timetable.weeklySchedule.forEach((day) => {
      if (!day.isRestDay && day.focusArea) {
        muscleDistribution[day.focusArea] = (muscleDistribution[day.focusArea] || 0) + 1;
      }
    });
  }
  const completedWorkouts30d = workoutLogs.filter((w) => w.status === "completed").length;
  const avgWorkoutCompletion = avg(workoutLogs, "completionPercentage");

  // 4. Focus / Pomodoro
  const focus7d = focusLogs.filter((f) => f.date >= start7);
  const focusMinutes7d = focus7d.reduce((s, f) => s + (Number(f.durationMin) || 0), 0);
  const focusMinutes30d = focusLogs.reduce((s, f) => s + (Number(f.durationMin) || 0), 0);

  // 5. Nutrition
  const foodByDay = foodLogs.reduce((acc, f) => {
    acc[f.date] = (acc[f.date] || 0) + (Number(f.calories) || 0);
    return acc;
  }, {});
  const loggedCalorieDays = Object.values(foodByDay);
  const avgDailyCalories7d = loggedCalorieDays.length
    ? Math.round(loggedCalorieDays.reduce((a, b) => a + b, 0) / loggedCalorieDays.length)
    : null;

  return {
    asOfDate: today,
    habits: {
      activeCount: habits.length,
      curWeekRatePct: curWeekHabitRate,
      prevWeekRatePct: prevWeekHabitRate,
      details: habitStats.slice(0, 25),
    },
    productivity: {
      completedTasks7d,
      pendingTasks7d,
      focusSessions7d: focus7d.length,
      focusMinutes7d,
      focusMinutes30d,
      overloadedUpcomingDays: overloadedDays,
    },
    fitness: {
      hasActiveTimetable: Boolean(timetable),
      timetableGoal: timetable?.goal || null,
      timetableLevel: timetable?.level || null,
      weeklySplitFocus: muscleDistribution,
      workoutsLogged30d: workoutLogs.length,
      completedWorkouts30d,
      avgCompletionPct: avgWorkoutCompletion,
      recentWorkouts: workoutLogs.slice(0, 7).map((w) => ({
        date: w.date,
        focusArea: w.focusArea,
        status: w.status,
        completionPct: w.completionPercentage,
        durationMin: w.actualDuration,
      })),
    },
    nutrition: {
      dailyCalorieGoal: calorieProfile?.dailyGoal || null,
      avgDailyCalories7d,
      loggedDays7d: loggedCalorieDays.length,
    },
    journal: {
      entries14d: journalEntries.length,
      avgMood: avg(journalEntries, "moodScore"),
      avgEnergy: avg(journalEntries, "energyLevel"),
      avgStress: avg(journalEntries, "stressLevel"),
      avgSleepHours: avg(journalEntries, "sleepHours"),
      avgProductivityHours: avg(journalEntries, "productivityHours"),
    },
    finance: financeOverview
      ? {
          totalIncome: financeOverview.kpis.totalIncome,
          totalExpenses: financeOverview.kpis.totalExpenses,
          savingsRatePct: financeOverview.kpis.savingsRatePct,
          budgetUtilizationPct: financeOverview.kpis.budgetUtilizationPct,
          healthScore: financeOverview.healthScore?.score ?? null,
        }
      : null,
    goals: financeGoals.slice(0, 6).map((g) => ({
      title: g.title,
      category: g.category,
      progressPct: Math.min(100, Math.round((Number(g.currentAmount) / Math.max(1, Number(g.targetAmount))) * 100)),
      status: g.status,
    })),
  };
}
