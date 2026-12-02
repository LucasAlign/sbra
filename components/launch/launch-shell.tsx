"use client";

import { useEffect, useState, type ReactNode } from "react";
import { LaunchWheel } from "./launch-wheel";
import { SbraMark } from "./sbra-mark";
import styles from "./launch-shell.module.css";

type Mode = "pending" | "wheel" | "app";

const hasAppLocation = () => new URLSearchParams(window.location.hash.replace(/^#/, "")).has("view");

/**
 * Opens on the category wheel. Choosing a category deep-links into the app via
 * the existing `#view=` hash; clearing the hash (Home button or browser Back)
 * returns to the wheel.
 */
export function LaunchShell({ children }: { children: ReactNode }) {
  const [mode, setMode] = useState<Mode>("pending");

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

  if (mode === "pending") return <div className={styles.blank} />;

  if (mode === "wheel") {
    return (
      <LaunchWheel
        onLaunch={(category) => {
          window.history.pushState(null, "", `#view=${category.view}`);
          setMode("app");
        }}
      />
    );
  }

  return (
    <>
      {children}
      <button
        type="button"
        className={styles.home}
        onClick={() => {
          window.history.pushState(null, "", window.location.pathname + window.location.search);
          setMode("wheel");
        }}
        aria-label="Back to SBRA home"
        title="SBRA home"
      >
        <SbraMark className={styles.homeMark} />
      </button>
    </>
  );
}
