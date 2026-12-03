"use client";

import { useEffect, useState } from "react";
import styles from "./member-ad.module.css";

export type MemberAd = { sponsor: string; headline: string; copy: string; action: string; logo: string; tone: string };

const ROTATE_MS = 7000;

const toneColor: Record<string, string> = {
  navy: "#2f8fdc",
  sage: "#3ecf8e",
  gold: "#f7d744",
  coral: "#e0343a"
};

function Logo({ ad }: { ad: MemberAd }) {
  const [broken, setBroken] = useState(false);
  if (broken || !ad.logo) {
    const monogram = ad.sponsor
      .split(/\s+/)
      .filter((w) => /^[A-Z]/.test(w))
      .slice(0, 2)
      .map((w) => w[0])
      .join("");
    return <span className={styles.monogram}>{monogram}</span>;
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={ad.logo} alt={`${ad.sponsor} logo`} onError={() => setBroken(true)} />;
}

/**
 * Rotating member promotion: a chrome rim sweeps the card, the backdrop drifts
 * in the sponsor's accent color, the headline rises in word by word, and a
 * progress bar counts down to the next ad. Hovering pauses the rotation.
 */
export function MemberAdBanner({ ads, spanish = false }: { ads: MemberAd[]; spanish?: boolean }) {
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  useEffect(() => {
    if (ads.length < 2 || paused) return;
    const timer = window.setTimeout(() => setIndex((i) => (i + 1) % ads.length), ROTATE_MS);
    return () => window.clearTimeout(timer);
  }, [ads.length, paused, index]);

  const ad = ads[index % ads.length];
  if (!ad) return null;
  const accent = toneColor[ad.tone] ?? "#2f8fdc";

  return (
    <aside
      className={styles.ad}
      style={{ ["--accent" as string]: accent, ["--rotate" as string]: `${ROTATE_MS}ms` }}
      aria-label={spanish ? "Promoción de miembro" : "Member promotion"}
      data-paused={paused || undefined}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className={styles.rim} aria-hidden />
      <span className={styles.glow} aria-hidden />
      <span className={styles.sheen} aria-hidden />

      <div className={styles.slide} key={`${index}-${ad.sponsor}`}>
        <div className={styles.logo}>
          <Logo ad={ad} />
        </div>
        <div className={styles.copy}>
          <p className={styles.kicker}>
            <span>{spanish ? "Promoción de miembro" : "Sample member promotion"}</span>
            {ad.sponsor}
          </p>
          <strong className={styles.headline}>
            {ad.headline.split(" ").map((word, i) => (
              <span key={i} style={{ animationDelay: `${120 + i * 45}ms` }}>
                {word}&nbsp;
              </span>
            ))}
          </strong>
          <small className={styles.body}>{ad.copy}</small>
        </div>
        <span className={styles.cta} aria-hidden>
          {ad.action}
          <svg viewBox="0 0 24 24">
            <path d="M5 12h13M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </span>
      </div>

      {ads.length > 1 && (
        <div className={styles.dots} role="tablist" aria-label={spanish ? "Promociones" : "Promotions"}>
          {ads.map((item, i) => (
            <button
              key={item.sponsor}
              type="button"
              role="tab"
              aria-selected={i === index}
              aria-label={item.sponsor}
              className={styles.dot}
              onClick={() => setIndex(i)}
            >
              {i === index && <span key={index} className={styles.progress} />}
            </button>
          ))}
        </div>
      )}
    </aside>
  );
}
