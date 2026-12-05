"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ViewKey } from "@/lib/types";
import { SbraMark } from "./sbra-mark";
import styles from "./launch-wheel.module.css";

export type LaunchCategory = {
  key: string;
  label: string;
  blurb: string;
  view: ViewKey;
  accent: string;
  icon: ReactNode;
};

const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 1.6, strokeLinecap: "round", strokeLinejoin: "round" } as const;

export const launchCategories: LaunchCategory[] = [
  {
    key: "live",
    label: "SBRA Live",
    blurb: "Feed, events & what's happening now",
    view: "community",
    accent: "#ff3b41",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="2.2" fill="currentColor" />
        <path d="M8.2 8.2a5.4 5.4 0 0 0 0 7.6M15.8 8.2a5.4 5.4 0 0 1 0 7.6" />
        <path d="M5.2 5.2a9.6 9.6 0 0 0 0 13.6M18.8 5.2a9.6 9.6 0 0 1 0 13.6" />
      </svg>
    )
  },
  {
    key: "directory",
    label: "Directory",
    blurb: "Find members & businesses",
    view: "directory",
    accent: "#2f8fdc",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <rect x="4.5" y="3" width="14" height="18" rx="2.2" />
        <path d="M2.8 7h3.4M2.8 12h3.4M2.8 17h3.4" />
        <circle cx="12" cy="10" r="2.6" />
        <path d="M8 17c.7-2.2 2.2-3.3 4-3.3s3.3 1.1 4 3.3" />
      </svg>
    )
  },
  {
    key: "savings",
    label: "Instant Savings",
    blurb: "Member-only offers & deals",
    view: "opportunities",
    accent: "#f7d744",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M3 12.6V4.4A1.4 1.4 0 0 1 4.4 3h8.2l8.4 8.4a1.4 1.4 0 0 1 0 2l-7.6 7.6a1.4 1.4 0 0 1-2 0z" />
        <circle cx="7.6" cy="7.6" r="1.3" />
        <path d="M14 8.5l-3 4.5h3.2l-2.6 4" />
      </svg>
    )
  },
  {
    key: "library",
    label: "Library",
    blurb: "Guides, recordings & resources",
    view: "learn",
    accent: "#2f8fdc",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M4 20V4.5M8 20V4.5M4 4.5h4M4 20h4" />
        <path d="M11 20V6.5h3.6V20z" />
        <path d="M16.4 7.4l3.3-.9 3 12.6-3.3.9z" />
        <path d="M2.5 20h19" />
      </svg>
    )
  },
  {
    key: "tools",
    label: "Tools",
    blurb: "CRM, referrals & business tools",
    view: "tools",
    accent: "#ff3b41",
    icon: (
      <svg viewBox="0 0 24 24" {...stroke}>
        <path d="M14.7 6.3a4 4 0 0 1 5.2-1.6l-2.7 2.7.4 2.4 2.4.4 2.7-2.7a4 4 0 0 1-5.4 5l-8.6 8.6a2 2 0 0 1-2.8-2.8l8.6-8.6a4 4 0 0 1 .2-3.4z" />
      </svg>
    )
  }
];

const RADIUS = 0.39; // fraction of wheel size
const REACH = 0.42; // proximity falloff, fraction of wheel size

export function LaunchWheel({ onLaunch, onAskGary }: { onLaunch: (category: LaunchCategory) => void; onAskGary: () => void }) {
  const stageRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const frame = useRef(0);
  const [launching, setLaunching] = useState<string | null>(null);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  const track = (clientX: number, clientY: number) => {
    cancelAnimationFrame(frame.current);
    frame.current = requestAnimationFrame(() => {
      const stage = stageRef.current;
      const wheel = wheelRef.current;
      if (!stage || !wheel) return;
      const box = wheel.getBoundingClientRect();
      const cx = box.left + box.width / 2;
      const cy = box.top + box.height / 2;
      stage.style.setProperty("--mx", `${clientX}px`);
      stage.style.setProperty("--my", `${clientY}px`);
      stage.style.setProperty("--tx", ((clientX - cx) / box.width).toFixed(3));
      stage.style.setProperty("--ty", ((clientY - cy) / box.height).toFixed(3));
      itemRefs.current.forEach((item) => {
        if (!item) return;
        const r = item.getBoundingClientRect();
        const dx = clientX - (r.left + r.width / 2);
        const dy = clientY - (r.top + r.height / 2);
        const p = Math.max(0, 1 - Math.hypot(dx, dy) / (box.width * REACH));
        item.style.setProperty("--p", (p * p).toFixed(3));
      });
    });
  };

  const reset = () => {
    cancelAnimationFrame(frame.current);
    stageRef.current?.style.setProperty("--tx", "0");
    stageRef.current?.style.setProperty("--ty", "0");
    itemRefs.current.forEach((item) => item?.style.setProperty("--p", "0"));
  };

  const launch = (category: LaunchCategory) => {
    if (launching) return;
    setLaunching(category.key);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => onLaunch(category), reduced ? 0 : 520);
  };

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-launching={launching ?? undefined}
      onPointerMove={(event) => event.pointerType === "mouse" && track(event.clientX, event.clientY)}
      onPointerLeave={reset}
    >
      <div className={styles.spotlight} aria-hidden />
      <div className={styles.grain} aria-hidden />

      <main className={styles.center}>
        <div ref={wheelRef} className={styles.wheel}>
          <div className={styles.rings} aria-hidden>
            <span />
            <span />
            <span />
          </div>

          <div className={styles.core}>
            <button type="button" className={styles.gary} onClick={onAskGary} aria-label="Ask Gary, your SBRA guide">
              <span className={styles.garyHalo} aria-hidden />
              <SbraMark className={styles.mark} />
            </button>
            <h1 className={styles.wordmark}>SBRA</h1>
            <p className={styles.tagline}>Be Better. Grow Faster.</p>
            <button type="button" className={styles.askPill} onClick={onAskGary} tabIndex={-1}>
              <span aria-hidden /> Ask Gary
            </button>
          </div>

          <nav aria-label="SBRA categories">
            {launchCategories.map((category, index) => {
              const angle = -90 + (360 / launchCategories.length) * index;
              const rad = (angle * Math.PI) / 180;
              return (
                <button
                  key={category.key}
                  ref={(node) => {
                    itemRefs.current[index] = node;
                  }}
                  type="button"
                  className={styles.item}
                  data-active={launching === category.key || undefined}
                  style={{
                    left: `${50 + Math.cos(rad) * RADIUS * 100}%`,
                    top: `${50 + Math.sin(rad) * RADIUS * 100}%`,
                    ["--accent" as string]: category.accent,
                    ["--delay" as string]: `${index * 70}ms`
                  }}
                  onClick={() => launch(category)}
                  aria-describedby={`launch-${category.key}`}
                >
                  <span className={styles.disc}>
                    <span className={styles.ring} aria-hidden />
                    <span className={styles.glyph} aria-hidden>
                      {category.icon}
                    </span>
                  </span>
                  <span className={styles.label}>{category.label}</span>
                  <span id={`launch-${category.key}`} className={styles.blurb}>
                    {category.blurb}
                  </span>
                </button>
              );
            })}
          </nav>
        </div>
      </main>

      <footer className={styles.footer}>Small Business Resource Association</footer>
    </div>
  );
}
