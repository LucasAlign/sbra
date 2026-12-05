"use client";

import { useEffect, useMemo, useState } from "react";
import { directoryCategory } from "@/lib/directory-quality";
import { searchDirectory, stem, words } from "@/lib/directory-search";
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
const PERK_KEYWORDS: Record<string, string> = {"movies": "movie movies cinema theater film entertainment", "parks": "theme park parks disney amusement attractions family vacation", "hotels": "hotel hotels travel stay lodging vacation trip", "cars": "car cars rental rent travel trip vehicle", "air": "flight flights airline plane travel trip vacation", "phones": "phone phones cell mobile wireless plan", "tech": "computer laptop software tech technology electronics", "family": "shopping dining restaurant restaurants food stores retail"};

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

type Tab = "offers" | "perks" | "insurance";

/** Every word of the query appears in the text, as typed or as a word form ("consultations" → consultation). */
function mentions(text: string, query: string) {
  const list = words(text);
  const stems = list.map(stem);
  const terms = words(query).filter((w) => w.length > 1 && !["a", "an", "the", "for", "my", "i", "need", "and", "of", "to"].includes(w));
  return terms.length > 0 && terms.every((t) => list.some((w, i) => w === t || stems[i] === stem(t) || (t.length >= 3 && w.startsWith(t))));
}

export function InstantSavings({
  businesses,
  myBusinessId,
  onOpenOffer,
  onAsk,
  spanish = false,
  initialTab
}: {
  businesses: Business[];
  myBusinessId?: string;
  onOpenOffer: (business: Business) => void;
  onAsk: () => void;
  spanish?: boolean;
  initialTab?: string;
}) {
  const t = (en: string, es: string) => (spanish ? es : en);
  const asTab = (value?: string) => (value === "offers" || value === "perks" || value === "insurance" ? value : undefined);
  const [tab, setTab] = useState<Tab>(asTab(initialTab) ?? "offers");
  useEffect(() => {
    const next = asTab(initialTab);
    if (next) setTab(next);
  }, [initialTab]);
  const [query, setQuery] = useState("");
  const [kind, setKind] = useState<"all" | DealKind>("all");
  const [industry, setIndustry] = useState("all");

  const deals = useMemo(
    () =>
      businesses
        .map(toDeal)
        .filter((d): d is Deal => Boolean(d))
        .sort((a, b) => a.business.name.localeCompare(b.business.name)),
    [businesses]
  );
  const industries = useMemo(
    () => [...new Set(deals.map((d) => directoryCategory(d.business.category)))].sort(),
    [deals]
  );

  const searching = query.trim().length > 0;
  // Offers: the directory's search (names, industries, plurals, typos, plain requests), plus anything the offer itself mentions.
  const matched = useMemo(() => {
    if (!searching) return deals;
    const byBusiness = new Map(deals.map((d) => [d.business.id, d]));
    const ranked = searchDirectory(deals.map((d) => d.business), query).results.map((b) => byBusiness.get(b.id)!);
    const fromOffer = deals.filter((d) => !ranked.includes(d) && mentions(d.text, query));
    return [...fromOffer, ...ranked];
  }, [deals, query, searching]);
  const inIndustry = matched.filter((d) => industry === "all" || directoryCategory(d.business.category) === industry);
  const shown = inIndustry.filter((d) => kind === "all" || d.kind === kind);
  const kindCount = (id: "all" | DealKind) => inIndustry.filter((d) => id === "all" || d.kind === id).length;

  const perks = PERKS.filter((p) => !searching || mentions(`${p.title} ${p.line} ${PERK_KEYWORDS[p.id] ?? ""}`, query));
  const phoneMatches = !searching || mentions("business phone systems phone voip vantage communications", query);
  const benefits = BENEFITS.filter((b) => !searching || mentions(`${b.title} ${b.description} insurance coverage`, query));
  const counts: Record<Tab, number> = { offers: matched.length, perks: perks.length + (phoneMatches ? 1 : 0), insurance: benefits.length };
  const myOfferMissing = myBusinessId && !deals.some((d) => d.business.id === myBusinessId);
  const total = counts.offers + counts.perks + counts.insurance;

  // While searching, jump to the tab that has results if the current one has none.
  const activeTab: Tab = searching && counts[tab] === 0 ? ((["offers", "perks", "insurance"] as Tab[]).find((k) => counts[k] > 0) ?? tab) : tab;
  const resetAll = () => { setQuery(""); setKind("all"); setIndustry("all"); };

  return (
    <div className={styles.savings}>
      <label className={styles.search}>
        {DirIcon.search}
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t("Search offers: “free consultation”, “roofing”, “hotel”…", "Buscar ofertas y beneficios…")} aria-label={t("Search savings", "Buscar ahorros")} />
        {query && (
          <button type="button" aria-label={t("Clear", "Borrar")} onClick={() => setQuery("")}>
            {DirIcon.close}
          </button>
        )}
      </label>

      <div className={styles.tabs} role="tablist" aria-label={t("Savings", "Ahorros")}>
        {([
          ["offers", t("Member offers", "Ofertas")],
          ["perks", t("Nationwide perks", "Beneficios")],
          ["insurance", t("Insurance", "Seguros")]
        ] as [Tab, string][]).map(([key, label]) => (
          <button key={key} type="button" role="tab" aria-selected={activeTab === key} onClick={() => setTab(key)}>
            {label} <span>{counts[key]}</span>
          </button>
        ))}
      </div>

      {searching && total === 0 && (
        <div className={styles.empty}>
          <strong>{t(`Nothing matches “${query.trim()}”`, `Nada coincide con “${query.trim()}”`)}</strong>
          <div className={styles.suggest}>
            <span>{t("Try", "Pruebe")}</span>
            {["Free consultation", "Insurance", "Website", "Cleaning", "Hotels", "Restaurant", "Notary"].map((q) => (
              <button key={q} type="button" onClick={() => setQuery(q)}>{q}</button>
            ))}
          </div>
          <button type="button" className={styles.linkBtn} onClick={onAsk}>{t("Ask the community on SBRA Live", "Pregunte en SBRA Live")}</button>
        </div>
      )}

      {/* ------------------------------------------------ member offers */}
      {activeTab === "offers" && (total > 0 || !searching) && (
        <section className={styles.section} aria-label={t("Member-to-member offers", "Ofertas entre miembros")}>
          <p className={styles.lede}>{t("Discounts members give each other. Tap one to see the details and contact the member.", "Descuentos entre miembros. Toque una para ver detalles.")}</p>
          <div className={styles.filters}>
            <div className={styles.kinds} role="group" aria-label={t("Offer type", "Tipo de oferta")}>
              {KINDS.map((k) => (
                <button key={k.id} type="button" aria-pressed={kind === k.id} onClick={() => setKind(k.id)}>
                  {spanish ? k.es : k.en} <span>{kindCount(k.id)}</span>
                </button>
              ))}
            </div>
            <select className={styles.industry} value={industry} onChange={(e) => setIndustry(e.target.value)} aria-label={t("Industry", "Industria")}>
              <option value="all">{t("All industries", "Todas las industrias")}</option>
              {industries.map((i) => <option key={i} value={i}>{i}</option>)}
            </select>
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
              <strong>{t("No offers match these filters", "Ninguna oferta coincide")}</strong>
              <button type="button" className={styles.linkBtn} onClick={resetAll}>{t("Show all offers", "Mostrar todas")}</button>
            </div>
          )}

          <a className={styles.share} href={SUBMIT_URL} target="_blank" rel="noreferrer">
            {DirIcon.tag}
            <span>
              <b>{myOfferMissing ? t("Add your business's offer", "Agregue su oferta") : t("Share a member discount", "Comparta un descuento")}</b>
              <small>{t("Give other members a reason to call you first.", "Dé a otros miembros una razón para llamarle primero.")}</small>
            </span>
            {DirIcon.chevron}
          </a>
        </section>
      )}

      {/* ------------------------------------------------ nationwide perks */}
      {activeTab === "perks" && (total > 0 || !searching) && (
        <section className={styles.section} aria-label={t("Nationwide member perks", "Beneficios nacionales")}>
          <p className={styles.lede}>
            {t("Included with membership. Perks open on sbrassociation.com; sign in with your SBRA login to see codes and pricing.", "Incluido con la membresía. Se abren en sbrassociation.com con su acceso de miembro.")}
          </p>
          {phoneMatches && (
            <a className={styles.featured} href={PHONE_URL} target="_blank" rel="noreferrer">
              <span className={styles.featuredIcon} aria-hidden>{DirIcon.phone}</span>
              <span className={styles.featuredCopy}>
                <small>{t("Featured perk", "Destacado")}</small>
                <b>{t("Business phone systems", "Sistemas telefónicos")}</b>
                <span>{t("Vantage Communications, free installation", "Vantage Communications, instalación gratis")}</span>
              </span>
              <span className={styles.price}>
                <b>$19.95</b>
                <small>{t("/ user / mo", "/ usuario / mes")}</small>
              </span>
            </a>
          )}
          {perks.length > 0 && (
            <div className={styles.perkGrid}>
              {perks.map((p) => (
                <a key={p.id} className={styles.perk} href={NATIONWIDE_URL} target="_blank" rel="noreferrer" style={{ ["--p1" as string]: p.hue[0], ["--p2" as string]: p.hue[1] }}>
                  <span className={styles.perkIcon} aria-hidden>{p.icon}</span>
                  <span>
                    <b>{spanish ? p.es : p.title}</b>
                    <small>{p.line}</small>
                  </span>
                </a>
              ))}
            </div>
          )}
          <a className={styles.more} href={NATIONWIDE_URL} target="_blank" rel="noreferrer">{t("See every perk on sbrassociation.com", "Ver todos en sbrassociation.com")} {DirIcon.chevron}</a>
        </section>
      )}

      {/* ------------------------------------------------ insurance */}
      {activeTab === "insurance" && (total > 0 || !searching) && (
        <section className={styles.section} aria-label={t("Member insurance programs", "Seguros para miembros")}>
          <p className={styles.lede}>{t("Coverage programs arranged for SBRA members.", "Programas de cobertura para miembros de SBRA.")}</p>
          <ul className={styles.deals}>
            {benefits.map((b) => (
              <li key={b.url}>
                <a className={styles.deal} href={b.url} target="_blank" rel="noreferrer">
                  <span className={styles.benefitIcon} aria-hidden>
                    <svg viewBox="0 0 24 24" {...ico}><path d="M12 3.5 5 6v5.5c0 4.3 3 7.6 7 9 4-1.4 7-4.7 7-9V6z" /><path d="m9 12 2 2 4-4" /></svg>
                  </span>
                  <span className={styles.dealText}>
                    <b>{b.title}</b>
                    <span>{b.description}</span>
                  </span>
                  <span className={styles.out} aria-hidden>{DirIcon.chevron}</span>
                </a>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
