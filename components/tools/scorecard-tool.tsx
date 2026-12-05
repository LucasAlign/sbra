"use client";

import { useState } from "react";
import { answerKey, RATING_LABELS, SCORE_SECTIONS, scoreAnswers, scoreBand, type ScoreAnswers, type ScoreSnapshot } from "@/lib/scorecard";
import { loadTool, saveTool, TOOL_KEYS } from "@/lib/tool-storage";
import styles from "./business-tools.module.css";

const fmtDate = (iso: string) => new Date(`${iso}T12:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });

function Gauge({ value, tone }: { value: number | null; tone: string }) {
  const r = 42, c = 2 * Math.PI * r;
  return (
    <div className={styles.gauge} data-tone={tone}>
      <svg viewBox="0 0 100 100" aria-hidden>
        <circle cx="50" cy="50" r={r} fill="none" stroke="rgba(255,255,255,0.08)" strokeWidth="9" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="currentColor" strokeWidth="9" strokeLinecap="round" strokeDasharray={`${((value ?? 0) / 100) * c} ${c}`} transform="rotate(-90 50 50)" />
      </svg>
      <span><b>{value ?? "—"}</b><small>/100</small></span>
    </div>
  );
}

export function ScorecardTool({ onOpenTool }: { onOpenTool?: (id: string) => void }) {
  const [answers, setAnswers] = useState<ScoreAnswers>(() => loadTool<ScoreAnswers>(TOOL_KEYS.scorecard, {}));
  const [history, setHistory] = useState<ScoreSnapshot[]>(() => loadTool<ScoreSnapshot[]>(TOOL_KEYS.scorecardHistory, []));
  const [savedNote, setSavedNote] = useState("");
  const result = scoreAnswers(answers);
  const band = result.overall !== null ? scoreBand(result.overall) : null;
  const last = history[history.length - 1];
  const delta = last && result.overall !== null ? result.overall - last.overall : null;
  const complete = result.answered === result.total;

  function answer(id: string, value: number) {
    const next = { ...answers, [id]: value };
    setAnswers(next);
    saveTool(TOOL_KEYS.scorecard, next);
    setSavedNote("");
  }
  function persistHistory(next: ScoreSnapshot[]) {
    setHistory(next);
    saveTool(TOOL_KEYS.scorecardHistory, next);
  }
  function save() {
    if (result.overall === null) return;
    const date = new Date().toISOString().slice(0, 10);
    const snap: ScoreSnapshot = { id: `sc-${Date.now()}`, date, overall: result.overall, sections: result.sections.map((s) => ({ key: s.key, label: s.label, pct: s.pct ?? 0 })) };
    persistHistory([...history.filter((h) => h.date !== date), snap]);
    setSavedNote(`Saved today's check-up. Come back in a month or two to see what changed.`);
  }

  return (
    <div className={styles.bt}>
      <section className={styles.scoreTop} aria-label="Your score">
        <Gauge value={result.overall} tone={band?.tone ?? "gray"} />
        <div className={styles.scoreText}>
          <small className={styles.label}>Business health</small>
          <h3>{band ? band.label : "Answer a few statements to get your score"}</h3>
          <p className={styles.hint}>
            {complete ? "All 12 answered." : `${result.answered} of ${result.total} answered.`}
            {delta !== null && delta !== 0 && <span className={styles.delta} data-up={delta > 0 || undefined}> {delta > 0 ? "▲" : "▼"} {Math.abs(delta)} since {fmtDate(last.date)}</span>}
          </p>
          <div className={styles.miniBars}>
            {result.sections.map((s) => (
              <a key={s.key} href={`#score-${s.key}`} className={styles.miniBar}>
                <span>{s.label.split(" ")[0]}</span>
                <i><em style={{ width: `${s.pct ?? 0}%` }} data-tone={s.pct === null ? "gray" : scoreBand(s.pct).tone} /></i>
                <b>{s.pct ?? "—"}</b>
              </a>
            ))}
          </div>
        </div>
        <div className={styles.scoreActions}>
          <button type="button" className={styles.primary} disabled={result.overall === null} onClick={save}>Save this check-up</button>
        </div>
      </section>
      {savedNote && <p className={styles.good} role="status">{savedNote}</p>}

      {result.weakest && result.answered >= 3 && (
        <section className={styles.focus} aria-label="Your focus area">
          <small className={styles.label}>Focus next on</small>
          <h4>{result.weakest.label} <span>{result.weakest.pct}%</span></h4>
          <p>{result.weakest.tip}</p>
          {onOpenTool && (
            <div className={styles.actions}>
              {result.weakest.tools.map((t) => <button key={t.id} type="button" className={styles.ghost} onClick={() => onOpenTool(t.id)}>{t.label} →</button>)}
            </div>
          )}
        </section>
      )}

      {SCORE_SECTIONS.map((section) => {
        const s = result.sections.find((x) => x.key === section.key)!;
        return (
          <section key={section.key} id={`score-${section.key}`} className={styles.card} aria-label={section.label}>
            <div className={styles.cardHead}>
              <h4>{section.label}</h4>
              <span className={styles.status} data-tone={s.pct === null ? "gray" : scoreBand(s.pct).tone}>{s.pct === null ? "Not answered" : `${s.pct}%`}</span>
            </div>
            {section.items.map((item, i) => {
              const id = answerKey(section.key, i);
              const current = answers[id];
              return (
                <div key={id} className={styles.statement}>
                  <p>{item}</p>
                  <div className={styles.rating} role="radiogroup" aria-label={item}>
                    {RATING_LABELS.map((label, n) => (
                      <button key={label} type="button" role="radio" aria-checked={current === n + 1} aria-label={`${n + 1}: ${label}`} title={label} onClick={() => answer(id, n + 1)}>
                        <b>{n + 1}</b><small>{label}</small>
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </section>
        );
      })}

      {history.length > 0 && (
        <section className={styles.card} aria-label="Past check-ups">
          <div className={styles.cardHead}><h4>Past check-ups · {history.length}</h4></div>
          <div className={styles.historyBars}>
            {history.slice(-12).map((h) => (
              <div key={h.id} title={`${fmtDate(h.date)}: ${h.overall}`}>
                <i style={{ height: `${h.overall}%` }} data-tone={scoreBand(h.overall).tone}><b>{h.overall}</b></i>
                <small>{fmtDate(h.date).replace(/, \d{4}$/, "")}</small>
              </div>
            ))}
          </div>
          <ul className={styles.rows}>
            {[...history].reverse().map((h) => (
              <li key={h.id}>
                <div className={styles.row}>
                  <span className={styles.rowMain}>
                    <b>{fmtDate(h.date)} · {h.overall}</b>
                    <small>{h.sections.map((x) => `${x.label.split(" ")[0]} ${x.pct}`).join(" · ")}</small>
                  </span>
                  <button type="button" className={styles.iconBtn} aria-label={`Delete check-up from ${fmtDate(h.date)}`} onClick={() => persistHistory(history.filter((x) => x.id !== h.id))}>
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round"><path d="M6 6l12 12M18 6 6 18" /></svg>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
