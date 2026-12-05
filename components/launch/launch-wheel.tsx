"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ViewKey } from "@/lib/types";
import { SbraMark } from "./sbra-mark";
import { toolIcon } from "../tools/tools-hub";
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

// The tools that fan out around the Tools button. Ids match the Tools hub.
export const launchTools: { id: string; label: string; blurb: string; accent: string }[] = [
  { id: "networking-crm", label: "CRM", blurb: "Customers, follow-ups & notes", accent: "#2f8fdc" },
  { id: "referral-roi", label: "Referrals", blurb: "Points from the connections you make", accent: "#ff3b41" },
  { id: "invoice-quote", label: "Invoices", blurb: "Quotes & invoices in a minute", accent: "#f7d744" },
  { id: "pricing-margin", label: "Pricing", blurb: "Price right & protect your margin", accent: "#2f8fdc" },
  { id: "marketing-content", label: "Marketing", blurb: "Posts, emails & a content plan", accent: "#ff3b41" },
  { id: "loan-cashflow", label: "Loans", blurb: "Payments & cash-flow runway", accent: "#f7d744" },
  { id: "breakeven-onepager", label: "Break-even", blurb: "What you need to sell to profit", accent: "#2f8fdc" },
  { id: "goal-kpi", label: "Goals", blurb: "Targets & the numbers that matter", accent: "#ff3b41" },
  { id: "health-scorecard", label: "Scorecard", blurb: "A quick business health check", accent: "#f7d744" },
  { id: "tax-calendar", label: "Tax dates", blurb: "Deadlines for your business type", accent: "#2f8fdc" },
  { id: "grant-finder", label: "Grants", blurb: "Local funding & free help", accent: "#ff3b41" },
  { id: "doc-templates", label: "Templates", blurb: "Contracts, letters & forms", accent: "#f7d744" }
];

const RADIUS = 0.39; // fraction of wheel size
const TOOL_RADIUS = 0.37; // fraction of wheel size for the tool ring
const REACH = 0.42; // proximity falloff, fraction of wheel size

export function LaunchWheel({
  onLaunch,
  onLaunchTool,
  onAskGary
}: {
  onLaunch: (category: LaunchCategory) => void;
  onLaunchTool?: (toolId: string) => void;
  onAskGary: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const frame = useRef(0);
  const toolRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const toolsButton = useRef<HTMLButtonElement | null>(null);
  const [launching, setLaunching] = useState<string | null>(null);
  const [toolsOpen, setToolsOpen] = useState(false);
  const [hoveredTool, setHoveredTool] = useState<string | null>(null);

  useEffect(() => () => cancelAnimationFrame(frame.current), []);

  // Escape closes the tool ring and hands focus back to the Tools button.
  useEffect(() => {
    if (!toolsOpen) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      closeTools();
    };
    window.addEventListener("keydown", onKey);
    const focusFirst = window.setTimeout(() => toolRefs.current[0]?.focus({ preventScroll: true }), 380);
    return () => {
      window.removeEventListener("keydown", onKey);
      window.clearTimeout(focusFirst);
    };
  }, [toolsOpen]);

  function closeTools() {
    setToolsOpen(false);
    setHoveredTool(null);
    toolsButton.current?.focus({ preventScroll: true });
  }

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
    if (category.key === "tools" && onLaunchTool) {
      if (toolsOpen) closeTools();
      else {
        reset();
        setToolsOpen(true);
      }
      return;
    }
    setLaunching(category.key);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => onLaunch(category), reduced ? 0 : 520);
  };

  const launchTool = (toolId: string) => {
    if (launching || !onLaunchTool) return;
    setLaunching(`tool:${toolId}`);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(() => onLaunchTool(toolId), reduced ? 0 : 520);
  };

  const shownTool = launchTools.find((tool) => tool.id === hoveredTool);

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-launching={launching ?? undefined}
      data-tools-open={toolsOpen || undefined}
      onPointerMove={(event) => !toolsOpen && event.pointerType === "mouse" && track(event.clientX, event.clientY)}
      onPointerLeave={reset}
      onClick={(event) => {
        // A click on the empty stage closes the tool ring.
        if (toolsOpen && !(event.target as HTMLElement).closest("button")) closeTools();
      }}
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
                    if (category.key === "tools") toolsButton.current = node;
                  }}
                  type="button"
                  className={styles.item}
                  data-active={launching === category.key || undefined}
                  data-tools={category.key === "tools" && onLaunchTool ? "" : undefined}
                  aria-expanded={category.key === "tools" && onLaunchTool ? toolsOpen : undefined}
                  aria-controls={category.key === "tools" && onLaunchTool ? "launch-tool-ring" : undefined}
                  tabIndex={toolsOpen && category.key !== "tools" ? -1 : undefined}
                  style={{
                    left: `${50 + Math.cos(rad) * RADIUS * 100}%`,
                    top: `${50 + Math.sin(rad) * RADIUS * 100}%`,
                    ["--accent" as string]: category.accent,
                    ["--delay" as string]: `${index * 70}ms`,
                    ["--dx" as string]: (-Math.cos(rad) * RADIUS).toFixed(4),
                    ["--dy" as string]: (-Math.sin(rad) * RADIUS).toFixed(4)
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

          {onLaunchTool && (
            <div id="launch-tool-ring" className={styles.toolRing} role="group" aria-label="Business tools" aria-hidden={!toolsOpen}>
              <span className={styles.toolOrbit} aria-hidden />
              <p className={styles.toolCaption} aria-live="polite">
                <b>{shownTool ? shownTool.label : "Choose a tool"}</b>
                <span>{shownTool ? shownTool.blurb : "Press Esc or tap Tools to close"}</span>
              </p>
              {launchTools.map((tool, index) => {
                const angle = -90 + (360 / launchTools.length) * index;
                const rad = (angle * Math.PI) / 180;
                return (
                  <button
                    key={tool.id}
                    ref={(node) => {
                      toolRefs.current[index] = node;
                    }}
                    type="button"
                    className={styles.tool}
                    tabIndex={toolsOpen ? 0 : -1}
                    data-active={launching === `tool:${tool.id}` || undefined}
                    style={{
                      ["--x" as string]: (Math.cos(rad) * TOOL_RADIUS).toFixed(4),
                      ["--y" as string]: (Math.sin(rad) * TOOL_RADIUS).toFixed(4),
                      ["--accent" as string]: tool.accent,
                      ["--i" as string]: index,
                      ["--spin" as string]: `${angle + 90}deg`
                    }}
                    onClick={() => launchTool(tool.id)}
                    onPointerEnter={() => setHoveredTool(tool.id)}
                    onPointerLeave={() => setHoveredTool((current) => (current === tool.id ? null : current))}
                    onFocus={(event) => event.currentTarget.matches(":focus-visible") && setHoveredTool(tool.id)}
                    aria-label={`${tool.label}: ${tool.blurb}`}
                  >
                    <span className={styles.toolDisc}>
                      <span className={styles.ring} aria-hidden />
                      <span className={styles.toolGlyph} aria-hidden>
                        {toolIcon(tool.id)}
                      </span>
                    </span>
                    <span className={styles.toolLabel}>{tool.label}</span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>

      <footer className={styles.footer}>Small Business Resource Association</footer>
    </div>
  );
}
