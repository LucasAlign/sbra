"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import type { ViewKey } from "@/lib/types";
import { SbraMark } from "./sbra-mark";
import { launchOptions, type LaunchOption, type LaunchTarget } from "./launch-options";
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
const RING_RADIUS = 0.37; // fraction of wheel size for a section's option ring
const REACH = 0.42; // proximity falloff, fraction of wheel size
const HOVER_INTENT_MS = 240; // how long the mouse rests on a section before its ring opens
const LEAVE_GRACE_MS = 320; // how long the mouse can stray outside before the ring closes
const SETTLE_MS = 520; // options ignore clicks until they've swirled into place
const LONG_PRESS_MS = 540; // on touch, holding a section this long goes straight in (matches the CSS fill)

export function LaunchWheel({
  onLaunch,
  onLaunchTarget,
  onAskGary
}: {
  onLaunch: (category: LaunchCategory) => void;
  onLaunchTarget?: (target: LaunchTarget) => void;
  onAskGary: () => void;
}) {
  const stageRef = useRef<HTMLDivElement>(null);
  const wheelRef = useRef<HTMLDivElement>(null);
  const itemRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const optionRefs = useRef<(HTMLButtonElement | null)[]>([]);
  const frame = useRef(0);
  const hoverTimer = useRef(0);
  const leaveTimer = useRef(0);
  const settleTimer = useRef(0);
  const pressTimer = useRef(0);
  const longPressed = useRef(false);
  // How the last press started. iOS doesn't reliably say on the click event itself.
  const lastPointer = useRef<"mouse" | "touch">("mouse");
  const settledRef = useRef(false);
  const [pressing, setPressing] = useState<string | null>(null);
  const [launching, setLaunching] = useState<string | null>(null);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [settled, setSettled] = useState(false);
  const [hovered, setHovered] = useState<string | null>(null);

  const openCategory = launchCategories.find((category) => category.key === openKey);
  const options: LaunchOption[] = openKey && onLaunchTarget ? launchOptions[openKey] ?? [] : [];

  useEffect(
    () => () => {
      cancelAnimationFrame(frame.current);
      window.clearTimeout(hoverTimer.current);
      window.clearTimeout(leaveTimer.current);
      window.clearTimeout(settleTimer.current);
      window.clearTimeout(pressTimer.current);
    },
    []
  );

  // Escape closes the ring and hands focus back to the section's button.
  useEffect(() => {
    if (!openKey) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") close(true);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [openKey]);

  function open(key: string, focusFirst = false) {
    if (launching || !onLaunchTarget || !launchOptions[key]?.length) return;
    window.clearTimeout(leaveTimer.current);
    window.clearTimeout(settleTimer.current);
    reset();
    setHovered(null);
    setSettled(false);
    settledRef.current = false;
    setOpenKey(key);
    settleTimer.current = window.setTimeout(() => {
      settledRef.current = true;
      setSettled(true);
      if (focusFirst) optionRefs.current[0]?.focus({ preventScroll: true });
    }, SETTLE_MS);
  }

  function endPress() {
    window.clearTimeout(pressTimer.current);
    setPressing(null);
  }

  function close(refocus = false) {
    window.clearTimeout(hoverTimer.current);
    window.clearTimeout(leaveTimer.current);
    window.clearTimeout(settleTimer.current);
    const index = launchCategories.findIndex((category) => category.key === openKey);
    setOpenKey(null);
    setSettled(false);
    settledRef.current = false;
    setHovered(null);
    if (refocus && index >= 0) itemRefs.current[index]?.focus({ preventScroll: true });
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

  function reset() {
    cancelAnimationFrame(frame.current);
    stageRef.current?.style.setProperty("--tx", "0");
    stageRef.current?.style.setProperty("--ty", "0");
    itemRefs.current.forEach((item) => item?.style.setProperty("--p", "0"));
  }

  const zoomInto = (key: string, go: () => void) => {
    if (launching) return;
    window.clearTimeout(leaveTimer.current);
    setLaunching(key);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    window.setTimeout(go, reduced ? 0 : 520);
  };

  // Clicking a section: the open one (now in the middle) goes to its main page. A closed
  // one opens its ring on a touch screen or the keyboard, and goes straight in with a mouse.
  const select = (category: LaunchCategory, via: "mouse" | "touch" | "keyboard") => {
    if (launching) return;
    if (openKey === category.key || !onLaunchTarget || !launchOptions[category.key]?.length) {
      zoomInto(category.key, () => onLaunch(category));
      return;
    }
    if (via === "mouse") {
      window.clearTimeout(hoverTimer.current);
      zoomInto(category.key, () => onLaunch(category));
      return;
    }
    // Keyboard users land on the first option; on touch nothing gets a focus ring.
    open(category.key, via === "keyboard");
  };

  const shown = options.find((option) => option.id === hovered);

  return (
    <div
      ref={stageRef}
      className={styles.stage}
      data-launching={launching ?? undefined}
      data-ring-open={openKey ?? undefined}
      data-settled={settled || undefined}
      onPointerMove={(event) => !openKey && event.pointerType === "mouse" && track(event.clientX, event.clientY)}
      onPointerLeave={reset}
      onPointerDownCapture={(event) => {
        lastPointer.current = event.pointerType === "mouse" ? "mouse" : "touch";
      }}
      onClick={(event) => {
        // A tap on the empty stage closes the ring. Not while the options are still
        // swirling in: a quick tap aimed at an option would otherwise close it.
        if (openKey && settledRef.current && !(event.target as HTMLElement).closest("button")) close();
      }}
    >
      <div className={styles.spotlight} aria-hidden />
      <div className={styles.grain} aria-hidden />

      <main className={styles.center}>
        <div
          ref={wheelRef}
          className={styles.wheel}
          onPointerEnter={() => window.clearTimeout(leaveTimer.current)}
          onPointerLeave={(event) => {
            window.clearTimeout(hoverTimer.current);
            if (openKey && event.pointerType === "mouse") leaveTimer.current = window.setTimeout(() => close(), LEAVE_GRACE_MS);
          }}
        >
          <div className={styles.rings} aria-hidden>
            <span />
            <span />
            <span />
          </div>

          <div className={styles.core}>
            <button type="button" className={styles.gary} onClick={onAskGary} aria-label="Ask Gary, your SBRA guide" tabIndex={openKey ? -1 : undefined}>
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
              const hasRing = Boolean(onLaunchTarget && launchOptions[category.key]?.length);
              const isOpen = openKey === category.key;
              return (
                <button
                  key={category.key}
                  ref={(node) => {
                    itemRefs.current[index] = node;
                  }}
                  type="button"
                  className={styles.item}
                  data-active={launching === category.key || undefined}
                  data-open={isOpen || undefined}
                  aria-expanded={hasRing ? isOpen : undefined}
                  aria-controls={hasRing ? "launch-option-ring" : undefined}
                  tabIndex={openKey && !isOpen ? -1 : undefined}
                  style={{
                    left: `${50 + Math.cos(rad) * RADIUS * 100}%`,
                    top: `${50 + Math.sin(rad) * RADIUS * 100}%`,
                    ["--accent" as string]: category.accent,
                    ["--delay" as string]: `${index * 70}ms`,
                    ["--dx" as string]: (-Math.cos(rad) * RADIUS).toFixed(4),
                    ["--dy" as string]: (-Math.sin(rad) * RADIUS).toFixed(4)
                  }}
                  onPointerEnter={(event) => {
                    if (event.pointerType !== "mouse" || !hasRing || openKey) return;
                    window.clearTimeout(hoverTimer.current);
                    hoverTimer.current = window.setTimeout(() => open(category.key), HOVER_INTENT_MS);
                  }}
                  onPointerLeave={() => {
                    window.clearTimeout(hoverTimer.current);
                    endPress();
                  }}
                  onPointerDown={(event) => {
                    // Touch: a tap opens the ring; press and hold goes straight to the section.
                    if (event.pointerType === "mouse" || launching || isOpen) return;
                    longPressed.current = false;
                    setPressing(category.key);
                    window.clearTimeout(pressTimer.current);
                    pressTimer.current = window.setTimeout(() => {
                      longPressed.current = true;
                      setPressing(null);
                      if (openKey) close();
                      navigator.vibrate?.(12);
                      zoomInto(category.key, () => onLaunch(category));
                    }, LONG_PRESS_MS);
                  }}
                  onPointerUp={endPress}
                  onPointerCancel={endPress}
                  onContextMenu={(event) => event.preventDefault()}
                  data-pressing={pressing === category.key || undefined}
                  onClick={(event) => {
                    if (longPressed.current) {
                      // The hold already launched this section; ignore the click that follows.
                      longPressed.current = false;
                      return;
                    }
                    // A click with no pointer behind it (detail 0) came from Enter or Space.
                    select(category, event.detail === 0 ? "keyboard" : lastPointer.current);
                  }}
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

          {onLaunchTarget && (
            <div
              id="launch-option-ring"
              className={styles.optionRing}
              role="group"
              aria-label={openCategory ? `${openCategory.label} options` : "Section options"}
              aria-hidden={!openKey}
            >
              <span className={styles.orbit} aria-hidden />
              <p className={styles.caption} aria-live="polite">
                <b>{shown ? shown.label : openCategory?.label ?? ""}</b>
                <span>{shown ? shown.blurb : openCategory ? `Pick one, or tap ${openCategory.label} for everything` : ""}</span>
              </p>
              {/* Rendered for every section so the swirl has elements to animate both ways. */}
              {launchCategories.map((category) =>
                (launchOptions[category.key] ?? []).map((option, index, list) => {
                  const step = 360 / list.length;
                  const live = openKey === category.key;
                  return (
                    <button
                      key={`${category.key}-${option.id}`}
                      ref={(node) => {
                        if (live) optionRefs.current[index] = node;
                      }}
                      type="button"
                      className={styles.option}
                      data-live={live || undefined}
                      data-active={launching === `option:${category.key}:${option.id}` || undefined}
                      tabIndex={live ? 0 : -1}
                      aria-hidden={!live}
                      style={{
                        ["--a" as string]: `${index * step}deg`,
                        ["--i" as string]: index,
                        ["--n" as string]: list.length,
                        ["--accent" as string]: option.accent
                      }}
                      onClick={() => live && zoomInto(`option:${category.key}:${option.id}`, () => onLaunchTarget(option.target))}
                      onPointerEnter={() => live && setHovered(option.id)}
                      onPointerLeave={() => setHovered((current) => (current === option.id ? null : current))}
                      onFocus={(event) => live && event.currentTarget.matches(":focus-visible") && setHovered(option.id)}
                      aria-label={`${option.label}: ${option.blurb}`}
                    >
                      <span className={styles.optionDisc}>
                        <span className={styles.ring} aria-hidden />
                        <span className={styles.optionGlyph} aria-hidden>
                          {option.icon}
                        </span>
                      </span>
                      <span className={styles.optionLabel}>{option.label}</span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      </main>

      <p className={styles.touchHint} aria-hidden={Boolean(openKey)}>
        Tap to explore <i /> Press &amp; hold to go straight in
      </p>
      <footer className={styles.footer}>Small Business Resource Association</footer>
    </div>
  );
}
