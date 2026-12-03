"use client";

import { useMemo, useState } from "react";
import type { Business } from "@/lib/types";
import { sbraSupportResources, type SbraSupportResource } from "@/lib/sbra-content";
import { BizLogo, DirIcon, cleanOffer } from "@/components/directory/member-directory";
import styles from "./instant-savings.module.css";

const NATIONWIDE_URL = "https://www.sbrassociation.com/nationwide-discounts";
const SUBMIT_URL = "https://www.sbrassociation.com/show-us-your-discount";
const PHONE_URL = "https://www.sbrassociation.com/phone-systems";

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;

/** Perk categories SBRA lists for its nationwide discount program. Details sit behind the member login. */
const PERKS: { id: string; title: string; es: string; line: string; hue: [string, string]; icon: React.ReactNode }[] = [
  { id: "movies", title: "Movie tickets", es: "Cine", line: "Discounted tickets at major theaters", hue: ["#b81a1f", "#40090b"], icon: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="6" width="17" height="12" rx="2" /><path d="M3.5 10h17M8 6l-1.5 4M13 6l-1.5 4M18 6l-1.5 4" /></svg> },
  { id: "parks", title: "Theme parks", es: "Parques", line: "Savings on parks and attractions", hue: ["#c79b1f", "#2e2408"], icon: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="10" r="6.5" /><path d="M12 3.5v13M5.5 10h13M7.4 5.4l9.2 9.2M16.6 5.4l-9.2 9.2M8 21l4-4.5 4 4.5" /></svg> },
  { id: "hotels", title: "Hotels", es: "Hoteles", line: "Member rates on stays", hue: ["#2f8fdc", "#0c2338"], icon: <svg viewBox="0 0 24 24" {...ico}><path d="M3.5 19V6M3.5 15h17v4M20.5 15v-3a3 3 0 0 0-3-3h-7v6" /><circle cx="7" cy="11.5" r="1.8" /></svg> },
  { id: "cars", title: "Rental cars", es: "Autos", line: "Discounted rentals", hue: ["#3d5296", "#121a33"], icon: <svg viewBox="0 0 24 24" {...ico}><path d="M4 16v-4l2-5h12l2 5v4M4 16h16M4 16v2h3v-2M17 16v2h3v-2M4 12h16" /><circle cx="7.5" cy="14" r=".6" /><circle cx="16.5" cy="14" r=".6" /></svg> },
  { id: "air", title: "Airfare", es: "Vuelos", line: "Travel savings", hue: ["#1f6f8b", "#0a2129"], icon: <svg viewBox="0 0 24 24" {...ico}><path d="M10.5 13.5 3.5 11l1.5-1.5 7 .5 4.5-4.5a2 2 0 0 1 3 3L15 13l.5 7L14 21.5 11.5 14.5 8 18v2.5L6.5 22 5 19l-3-1.5L3.5 16H6z" /></svg> },
  { id: "phones", title: "Cell phones", es: "Celulares", line: "Plans and devices", hue: ["#8f1d22", "#1b0a0b"], icon: <svg viewBox="0 0 24 24" {...ico}><rect x="7" y="3" width="10" height="18" rx="2.5" /><path d="M11 17.5h2" /></svg> },
  { id: "tech", title: "Computers & tech", es: "Tecnología", line: "Laptops, software and more", hue: ["#5a6170", "#16181c"], icon: <svg viewBox="0 0 24 24" {...ico}><rect x="4.5" y="5" width="15" height="10" rx="1.5" /><path d="M2.5 19h19" /></svg> },
  { id: "family", title: "Shopping & dining", es: "Compras", line: "Family savings at stores and restaurants", hue: ["#a3471a", "#2b1208"], icon: <svg viewBox="0 0 24 24" {...ico}><path d="M5 8h14l-1 12H6z" /><path d="M9 8V6.5a3 3 0 0 1 6 0V8" /></svg> }
];

type DealKind = "percent" | "free" | "reward" | "deal";
type Deal = { business: Business; text: string; kind: DealKind; badge: string; value?: string };

/** Turn the free-text offer from the directory into a scannable badge. */
function toDeal(business: Business): Deal | null {
  const text = cleanOffer(business.memberOffer ?? "");
  // Some listings put a status ("nonprofit") in the offer field; only keep real offers.
  if (!/free|off|%|\$|discount|award|refer|consult|estimate|hosting/i.test(text)) return null;
  const pct = text.match(/(\d+)\s*%/);
  const value = text.match(/value\s*\$\s*([\d,]+)/i)?.[1] ?? text.match(/\$\s*([\d,]+)\s*monthly/i)?.[1];
  const valueLabel = value ? `$${value.replace(/\.00$/, "")}${/monthly/i.test(text) ? "/mo" : ""} value` : undefined;
  if (pct) return { business, text, kind: "percent", badge: `${pct[1]}% off`, value: valueLabel };
  if (/refer|award/i.test(text) && /\$\s*\d+|\b\d{3}\b/.test(text)) {
    const amount = text.match(/\$\s*(\d+)/)?.[1] ?? text.match(/\b(\d{3})\b/)?.[1];
    return { business, text, kind: "reward", badge: amount ? `$${amount} reward` : "Reward", value: valueLabel };
  }
  if (/free/i.test(text)) return { business, text, kind: "free", badge: "Free", value: valueLabel };
  return { business, text, kind: "deal", badge: "Deal", value: valueLabel };
}

/** Insurance and phone-system programs are membership benefits, so they live here rather than under Programs & help. */
export function isMemberBenefit(resource: SbraSupportResource) {
  return resource.group === "Benefits & policies" && /insurance|phone/i.test(resource.title);
}
const BENEFITS = sbraSupportResources.filter((r) => isMemberBenefit(r) && !/phone/i.test(r.title));

const KINDS: { id: "all" | DealKind; en: string; es: string }[] = [
  { id: "all", en: "All", es: "Todas" },
  { id: "percent", en: "% off", es: "% desc." },
  { id: "free", en: "Free", es: "Gratis" },
  { id: "reward", en: "Rewards", es: "Premios" }
];

export function InstantSavings({
  businesses,
  myBusinessId,
  onOpenOffer,
  onAsk,
  spanish = false
}: {
  businesses: Business[];
  myBusinessId?: string;
  onOpenOffer: (business: Business) => void;
  onAsk: () => void;
  spanish?: boolean;
}) {
  const t = (en: string, es: string) => (spanish ? es : en);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | DealKind>("all");

  const deals = useMemo(
    () =>
      businesses
        .map(toDeal)
        .filter((d): d is Deal => Boolean(d))
        .sort((a, b) => a.business.name.localeCompare(b.business.name)),
    [businesses]
  );

  const needle = query.trim().toLowerCase();
  const shown = deals.filter(
    (d) =>
      (kind === "all" || d.kind === kind) &&
      (!needle || `${d.business.name} ${d.business.category} ${d.text}`.toLowerCase().includes(needle))
  );
  const perks = PERKS.filter((p) => !needle || `${p.title} ${p.line}`.toLowerCase().includes(needle));
  const counts = useMemo(() => {
    const c: Record<string, number> = { all: deals.length };
    for (const d of deals) c[d.kind] = (c[d.kind] ?? 0) + 1;
    return c;
  }, [deals]);
  const myOfferMissing = myBusinessId && !deals.some((d) => d.business.id === myBusinessId);

  return (
    <div className={styles.savings}>
      <label className={styles.search}>
        {DirIcon.search}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search perks and member offers…", "Buscar beneficios y ofertas…")} />
        {query && (
          <button type="button" aria-label={t("Clear", "Borrar")} onClick={() => setQuery("")}>
            {DirIcon.close}
          </button>
        )}
      </label>

      {/* ------------------------------------------------ nationwide perks */}
      {(perks.length > 0 || !needle) && (
        <section className={styles.section} aria-labelledby="perks-h">
          <header className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>{t("Included with membership", "Incluido con la membresía")}</p>
              <h3 id="perks-h">{t("Nationwide member perks", "Beneficios nacionales")}</h3>
            </div>
            <a className={styles.link} href={NATIONWIDE_URL} target="_blank" rel="noreferrer">
              {t("See all perks", "Ver todos")} {DirIcon.chevron}
            </a>
          </header>

          {!needle && (
            <a className={styles.featured} href={PHONE_URL} target="_blank" rel="noreferrer">
              <span className={styles.featuredIcon} aria-hidden>{DirIcon.phone}</span>
              <span className={styles.featuredCopy}>
                <small>{t("Featured member perk", "Beneficio destacado")}</small>
                <b>{t("Business phone systems", "Sistemas telefónicos")}</b>
                <span>{t("SBRA member pricing from Vantage Communications, with free installation.", "Precio para miembros de Vantage Communications, con instalación gratis.")}</span>
              </span>
              <span className={styles.price}>
                <b>$19.95</b>
                <small>{t("per user / month", "por usuario / mes")}</small>
              </span>
            </a>
          )}

          <div className={styles.perkRail}>
            {perks.map((p) => (
              <a
                key={p.id}
                className={styles.perk}
                href={NATIONWIDE_URL}
                target="_blank"
                rel="noreferrer"
                style={{ ["--p1" as string]: p.hue[0], ["--p2" as string]: p.hue[1] }}
              >
                <span className={styles.perkIcon} aria-hidden>{p.icon}</span>
                <b>{spanish ? p.es : p.title}</b>
                <small>{p.line}</small>
              </a>
            ))}
          </div>
          <p className={styles.note}>
            <svg viewBox="0 0 24 24" {...ico} aria-hidden><rect x="5" y="10.5" width="14" height="10" rx="2" /><path d="M8 10.5V8a4 4 0 0 1 8 0v2.5" /></svg>
            {t("Perks open on sbrassociation.com. Sign in with your SBRA member login to see codes and current pricing.", "Los beneficios se abren en sbrassociation.com con su acceso de miembro.")}
          </p>
        </section>
      )}

      {/* ------------------------------------------------ member benefits */}
      {BENEFITS.some((b) => !needle || `${b.title} ${b.description}`.toLowerCase().includes(needle)) && (
        <section className={styles.section} aria-labelledby="benefits-h">
          <header className={styles.sectionHead}>
            <div>
              <p className={styles.kicker}>{t("Coverage for members", "Cobertura para miembros")}</p>
              <h3 id="benefits-h">{t("Member insurance programs", "Seguros para miembros")}</h3>
            </div>
          </header>
          <div className={styles.benefits}>
            {BENEFITS.filter((b) => !needle || `${b.title} ${b.description}`.toLowerCase().includes(needle)).map((b) => (
              <a key={b.url} className={styles.benefit} href={b.url} target="_blank" rel="noreferrer">
                <span className={styles.benefitIcon} aria-hidden>
                  <svg viewBox="0 0 24 24" {...ico}><path d="M12 3.5 5 6v5.5c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6z" /><path d="m9 12 2 2 4-4" /></svg>
                </span>
                <span>
                  <b>{b.title}</b>
                  <small>{b.description}</small>
                </span>
              </a>
            ))}
          </div>
        </section>
      )}

      {/* ------------------------------------------------ member offers */}
      <section className={styles.section} aria-labelledby="m2m-h">
        <header className={styles.sectionHead}>
          <div>
            <p className={styles.kicker}>{t("From members, for members", "De miembros para miembros")}</p>
            <h3 id="m2m-h">
              {t("Member-to-member offers", "Ofertas entre miembros")} <span className={styles.count}>{deals.length}</span>
            </h3>
          </div>
        </header>

        <div className={styles.kinds} role="tablist">
          {KINDS.map((k) => (
            <button key={k.id} type="button" role="tab" aria-selected={kind === k.id} onClick={() => setKind(k.id)}>
              {spanish ? k.es : k.en}
              <span>{counts[k.id] ?? 0}</span>
            </button>
          ))}
        </div>

        {shown.length ? (
          <ul className={styles.deals}>
            {shown.map((d) => (
              <li key={d.business.id}>
                <button type="button" className={styles.deal} onClick={() => onOpenOffer(d.business)}>
                  <BizLogo business={d.business} size="sm" />
                  <span className={styles.dealText}>
                    <b>{d.business.name}</b>
                    <span>{d.text}</span>
                  </span>
                  <span className={styles.dealEnd}>
                    <span className={styles.badge} data-kind={d.kind}>{d.badge}</span>
                    {d.value && <small>{d.value}</small>}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <div className={styles.empty}>
            <p>{t("No offers match that search.", "Ninguna oferta coincide.")}</p>
            <button type="button" onClick={() => { setQuery(""); setKind("all"); }}>{t("Show all offers", "Mostrar todas")}</button>
          </div>
        )}
      </section>

      <div className={styles.ctas}>
        <a className={styles.cta} href={SUBMIT_URL} target="_blank" rel="noreferrer">
          {DirIcon.tag}
          <span>
            <b>{myOfferMissing ? t("Add your business's offer", "Agregue su oferta") : t("Share a member discount", "Comparta un descuento")}</b>
            <small>{t("Give other members a reason to call you first.", "Dé a otros miembros una razón para llamarle primero.")}</small>
          </span>
        </a>
        <button type="button" className={styles.cta} onClick={onAsk}>
          {DirIcon.search}
          <span>
            <b>{t("Looking for something else?", "¿Busca otra cosa?")}</b>
            <small>{t("Ask the community on SBRA Live.", "Pregunte a la comunidad en SBRA Live.")}</small>
          </span>
        </button>
      </div>
    </div>
  );
}
