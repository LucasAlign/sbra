"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import { AskGary } from "../gary/ask-gary";
import { LaunchWheel } from "./launch-wheel";
import { targetHash } from "./launch-options";
import { SbraMark } from "./sbra-mark";
import styles from "./launch-shell.module.css";

type Mode = "pending" | "wheel" | "app";

const hasAppLocation = () => new URLSearchParams(window.location.hash.replace(/^#/, "")).has("view");

/**
 * Opens on the category wheel. Choosing a category deep-links into the app via
 * the existing `#view=` hash; clearing the hash (Home button or browser Back)
 * returns to the wheel. The SBRA mark (wheel center, or the floating button in
 * the app) opens Ask Gary, which stays mounted across both so the
 * conversation carries over.
 */
export function LaunchShell({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("pending");
  const [garyOpen, setGaryOpen] = useState(false);

  useEffect(() => {
    const sync = () => setMode(hasAppLocation() ? "app" : "wheel");
    sync();
    window.addEventListener("hashchange", sync);
    window.addEventListener("popstate", sync);
    return () => {
      window.removeEventListener("hashchange", sync);
      window.removeEventListener("popstate", sync);
    };
  }, []);

  const enterApp = useCallback((view: string) => {
    window.history.pushState(null, "", `#view=${view}`);
    setMode("app");
  }, []);

  const goHome = useCallback(() => {
    window.history.pushState(null, "", window.location.pathname + window.location.search);
    setMode("wheel");
  }, []);

  const closeGary = useCallback(() => setGaryOpen(false), []);

  if (mode === "pending") return <div className={styles.blank} />;

  return (
    <>
      {mode === "wheel" ? (
        <LaunchWheel
          onLaunch={(category) => enterApp(category.view)}
          onLaunchTarget={(target) => {
            window.history.pushState(null, "", `#${targetHash(target)}`);
            setMode("app");
          }}
          onAskGary={() => setGaryOpen(true)}
        />
      ) : (
        <>
          {children}
          <div className={styles.dock} data-gary-ui>
            <button type="button" className={styles.home} onClick={goHome} aria-label="Back to SBRA home" title="SBRA home">
              <svg viewBox="0 0 24 24" aria-hidden>
                <circle cx="12" cy="12" r="8.5" fill="none" stroke="currentColor" strokeWidth="1.5" />
                {[0, 72, 144, 216, 288].map((a) => (
                  <circle key={a} cx={12 + 8.5 * Math.sin((a * Math.PI) / 180)} cy={12 - 8.5 * Math.cos((a * Math.PI) / 180)} r="1.9" fill="currentColor" />
                ))}
                <circle cx="12" cy="12" r="2.4" fill="currentColor" />
              </svg>
            </button>
            <button type="button" className={styles.gary} onClick={() => setGaryOpen(true)} aria-label="Ask Gary" title="Ask Gary">
              <SbraMark className={styles.garyMark} />
            </button>
          </div>
        </>
      )}
      <AskGary open={garyOpen} onClose={closeGary} onEnterApp={enterApp} onGoHome={goHome} />
    </>
  );
}
