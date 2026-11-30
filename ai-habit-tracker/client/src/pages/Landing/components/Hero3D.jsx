import React, { useState } from "react";
import { Link } from "react-router-dom";
import {
  Flame,
  Zap,
  Check,
  ArrowRight,
  Dumbbell,
  BookOpen,
  Droplets,
  Brain,
  Calendar,
  Activity,
} from "lucide-react";
import s from "./Hero3D.module.css";

const HABITS = [
  { id: "water", label: "Hydration — 3L water", time: "07:30", icon: Droplets, xp: 10 },
  { id: "workout", label: "Strength session — Upper A", time: "08:15", icon: Dumbbell, xp: 25 },
  { id: "focus", label: "Deep work block — 90m", time: "10:30", icon: Brain, xp: 20 },
  { id: "read", label: "Evening reading — 20 pages", time: "21:30", icon: BookOpen, xp: 15 },
];

const WEEK_BARS = [
  { day: "M", pct: 75 },
  { day: "T", pct: 100 },
  { day: "W", pct: 75 },
  { day: "T", pct: 100 },
  { day: "F", pct: 50 },
  { day: "S", pct: 100 },
];

export default function Hero3D() {
  const [done, setDone] = useState(["water", "workout"]);

  const toggle = (id) =>
    setDone((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

  const count = done.length;
  const pct = Math.round((count / HABITS.length) * 100);
  const xp = HABITS.filter((h) => done.includes(h.id)).reduce((acc, h) => acc + h.xp, 0);
  const allDone = count === HABITS.length;

  return (
    <section className={s.hero} id="hero">
      {/* Left: Editorial Product Copy */}
      <div className={s.copy}>
        <div className={s.eyebrow}>
          <span className={s.eyebrowDot} />
          <span>PERSONAL EXECUTION SYSTEM</span>
        </div>

        <h1 className={s.title}>
          Discipline,
          <br />
          measured daily.
        </h1>

        <p className={s.sub}>
          One structured workspace for your daily habits, workout splits, calorie
          targets, and deep focus blocks. Backed by an AI coach that reads your
          actual logs instead of giving generic advice.
        </p>

        <div className={s.actions}>
          <Link to="/signup" className={s.primary}>
            <span>Start Free</span>
            <ArrowRight size={17} strokeWidth={2.5} />
          </Link>
          <Link to="/login" className={s.secondary}>
            Log In
          </Link>
        </div>

        <div className={s.specs}>
          <div className={s.specItem}>
            <Flame size={16} strokeWidth={2.3} />
            <div>
              <strong>Streaks & XP</strong>
              <span>Zero-fluff daily accountability</span>
            </div>
          </div>
          <div className={s.specItem}>
            <Calendar size={16} strokeWidth={2.3} />
            <div>
              <strong>Time & Training</strong>
              <span>Unified planner & workout split</span>
            </div>
          </div>
          <div className={s.specItem}>
            <Activity size={16} strokeWidth={2.3} />
            <div>
              <strong>AI Coach</strong>
              <span>Grounded in your 30-day data</span>
            </div>
          </div>
        </div>
      </div>

      {/* Right: Grounded Interactive App Window */}
      <div className={s.previewWrap}>
        <div className={s.window}>
          {/* Window Chrome */}
          <div className={s.windowBar}>
            <div className={s.windowDots} aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <span className={s.windowUrl}>habitai.app/today</span>
            <span className={s.windowBadge}>
              {count}/{HABITS.length} DONE
            </span>
          </div>

          {/* Window Body */}
          <div className={s.windowBody}>
            {/* Top Summary Strip */}
            <div className={s.summaryRow}>
              <div className={s.summaryBlock}>
                <span className={s.summaryLabel}>DAILY COMPLETION</span>
                <strong className={s.summaryVal}>{pct}%</strong>
              </div>
              <div className={s.summaryDivider} />
              <div className={s.summaryBlock}>
                <span className={s.summaryLabel}>ACTIVE STREAK</span>
                <strong className={s.summaryVal}>{allDone ? "15d" : "14d"}</strong>
              </div>
              <div className={s.summaryDivider} />
              <div className={s.summaryBlock}>
                <span className={s.summaryLabel}>SESSION XP</span>
                <strong className={s.summaryVal}>+{xp}</strong>
              </div>
            </div>

            {/* Linear Progress Bar */}
            <div className={s.progressTrack} aria-hidden="true">
              <div className={s.progressFill} style={{ width: `${pct}%` }} />
            </div>

            {/* Interactive Checklist */}
            <ul className={s.list}>
              {HABITS.map((h) => {
                const Icon = h.icon;
                const isOn = done.includes(h.id);
                return (
                  <li key={h.id}>
                    <button
                      type="button"
                      aria-pressed={isOn}
                      onClick={() => toggle(h.id)}
                      className={`${s.row} ${isOn ? s.rowDone : ""}`}
                    >
                      <span className={s.checkBox}>
                        {isOn && <Check size={13} strokeWidth={3.2} />}
                      </span>
                      <Icon size={16} strokeWidth={2.2} className={s.rowIcon} />
                      <span className={s.rowLabel}>{h.label}</span>
                      <span className={s.rowTime}>{h.time}</span>
                      <span className={s.rowXp}>+{h.xp} XP</span>
                    </button>
                  </li>
                );
              })}
            </ul>

            {/* 7-Day Consistency Bar */}
            <div className={s.weekBox}>
              <div className={s.weekHead}>
                <span>7-DAY CONSISTENCY</span>
                <span>TRY CLICKING A HABIT ABOVE</span>
              </div>
              <div className={s.weekBars}>
                {WEEK_BARS.map((b, idx) => (
                  <div key={idx} className={s.barCol}>
                    <div className={s.barTrack}>
                      <div className={s.barFill} style={{ height: `${b.pct}%` }} />
                    </div>
                    <span>{b.day}</span>
                  </div>
                ))}
                <div className={`${s.barCol} ${s.barToday}`}>
                  <div className={s.barTrack}>
                    <div className={s.barFill} style={{ height: `${Math.max(pct, 12)}%` }} />
                  </div>
                  <span>S</span>
                </div>
              </div>
            </div>

            {/* Grounded Coach Note */}
            <div className={s.coachBar}>
              <Zap size={15} strokeWidth={2.5} />
              <span>
                {allDone
                  ? "All 4 blocks closed. 15-day streak locked in."
                  : `${HABITS.length - count} block${HABITS.length - count === 1 ? "" : "s"} remaining today to protect your 14-day streak.`}
              </span>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
