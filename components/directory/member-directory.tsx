"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { Business, CommunityPost, Member } from "@/lib/types";
import { initials } from "@/lib/seed-data";
import { directoryCategory } from "@/lib/directory-quality";
import type { DirectorySearch } from "@/lib/directory-search";
import styles from "./member-directory.module.css";

/* ----------------------------------------------------------- shared bits */

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
export const DirIcon = {
  search: <svg viewBox="0 0 24 24" {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  bookmark: <svg viewBox="0 0 24 24" {...ico}><path d="M6 3.5h12v17l-6-4.2-6 4.2z" /></svg>,
  referral: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>,
  grid: <svg viewBox="0 0 24 24" {...ico}><rect x="4" y="4" width="7" height="7" rx="1.5" /><rect x="13" y="4" width="7" height="7" rx="1.5" /><rect x="4" y="13" width="7" height="7" rx="1.5" /><rect x="13" y="13" width="7" height="7" rx="1.5" /></svg>,
  list: <svg viewBox="0 0 24 24" {...ico}><path d="M9 6h11M9 12h11M9 18h11" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>,
  tag: <svg viewBox="0 0 24 24" {...ico}><path d="M3.5 12.5V4.5h8l9 9-8 8z" /><circle cx="8" cy="9" r="1.4" /></svg>,
  globe: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.6 2.5 14.4 0 17M12 3.5c-2.5 2.6-2.5 14.4 0 17" /></svg>,
  phone: <svg viewBox="0 0 24 24" {...ico}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" /></svg>,
  mail: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>,
  pin: <svg viewBox="0 0 24 24" {...ico}><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>,
  close: <svg viewBox="0 0 24 24" {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m9 6 6 6-6 6" /></svg>,
  check: (
    <svg viewBox="0 0 24 24">
      <path d="m12 2 2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" fill="currentColor" />
      <path d="m8.5 12.2 2.3 2.3 4.7-4.8" fill="none" stroke="#0b0c0e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
};

/** A stable cover color per category, drawn from the SBRA palette. */
const COVERS = [
  ["#b81a1f", "#3a0a0c"],
  ["#2f8fdc", "#0c2338"],
  ["#5a6170", "#16181c"],
  ["#c79b1f", "#2e2408"],
  ["#3d5296", "#121a33"],
  ["#8f1d22", "#1b0a0b"],
  ["#1f6f8b", "#0a2129"]
];
function coverFor(category: string) {
  let h = 0;
  for (const ch of directoryCategory(category)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  const [a, b] = COVERS[h % COVERS.length];
  return { ["--c1" as string]: a, ["--c2" as string]: b };
}

// The SBRA mark is a placeholder in the source data, not the member's logo.
const PLACEHOLDER_LOGOS = new Set(["/sbra-mark.png"]);

export function BizLogo({ business, size = "md" }: { business: Business; size?: "sm" | "md" | "lg" }) {
  const [broken, setBroken] = useState(false);
  const cls = `${styles.logo} ${styles[`logo_${size}`]}`;
  if (!business.logo || PLACEHOLDER_LOGOS.has(business.logo) || broken) {
    return <span className={`${cls} ${styles.monogram}`} style={coverFor(business.category)}>{initials(business.name)}</span>;
  }
  return (
    <span className={cls}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={business.logo}
        alt=""
        loading="lazy"
        onError={() => setBroken(true)}
        // Google's favicon service answers unknown sites with a 16px generic globe; show initials instead.
        onLoad={(event) => {
          if (event.currentTarget.naturalWidth <= 16 && business.logo?.includes("google.com/s2/favicons")) setBroken(true);
        }}
      />
    </span>
  );
}

function useSaved() {
  const KEY = "sbra.app.savedBusinesses";
  const [saved, setSaved] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    try {
      setSaved(new Set(JSON.parse(window.localStorage.getItem(KEY) ?? "[]") as string[]));
    } catch {
      /* ignore */
    }
  }, []);
  const toggle = useCallback((id: string) => {
    setSaved((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      try {
        window.localStorage.setItem(KEY, JSON.stringify([...next]));
      } catch {
        /* ignore */
      }
      return next;
    });
  }, []);
  return [saved, toggle] as const;
}

export function cleanOffer(offer: string) {
  return offer
    .replace(/<br\s*\/?\s*>/gi, " — ")
    .replace(/Monetary Value of Discount or Offer\*?:\s*/i, "")
    .replace(/^Member Offer:\s*/i, "")
    .trim();
}

/* ------------------------------------------------------------- directory */

type SortKey = "name" | "category";

export function MemberDirectory({
  businesses,
  membersByBusiness,
  categories,
  categoryFilter,
  search,
  searchInfo,
  onCategoryFilter,
  onSearch,
  onOpenBusiness,
  canRefer,
  onRefer,
  spanish = false,
  allowOffers = true
}: {
  businesses: Business[];
  membersByBusiness: Map<string, Member[]>;
  categories: string[];
  categoryFilter: string;
  search: string;
  searchInfo?: DirectorySearch;
  onCategoryFilter: (value: string) => void;
  onSearch: (value: string) => void;
  onOpenBusiness: (business: Business) => void;
  canRefer: (business: Business) => boolean;
  onRefer: (business: Business) => void;
  spanish?: boolean;
  allowOffers?: boolean;
}) {
  const [offersOnly, setOffersOnly] = useState(false);
  const [sort, setSort] = useState<{ key: SortKey | "best"; dir: 1 | -1 }>({ key: "name", dir: 1 });
  const searching = search.trim().length > 0;
  // While searching, show best matches first until the person picks a column to sort by.
  const [lastSearch, setLastSearch] = useState(search);
  if (searching !== (lastSearch.trim().length > 0)) {
    setLastSearch(search);
    setSort(searching ? { key: "best", dir: 1 } : { key: "name", dir: 1 });
  }
  const t = (en: string, es: string) => (spanish ? es : en);

  const visible = useMemo(() => {
    const list = offersOnly ? businesses.filter((b) => b.memberOffer) : [...businesses];
    if (sort.key === "best") return list;
    const value = (b: Business) => (sort.key === "name" ? b.name : `${directoryCategory(b.category)} ${b.name}`);
    return list.sort((a, b) => value(a).localeCompare(value(b)) * sort.dir);
  }, [businesses, offersOnly, sort]);

  const contactOf = (b: Business) => {
    const team = membersByBusiness.get(b.id) ?? [];
    return team.find((m) => m.isOwner) ?? team[0];
  };

  const quote = (words: string[]) => words.map((w) => `“${w}”`).join(", ");
  const suggestions = spanish ? [] : ["Signs", "Plumber", "Accountant", "Insurance", "Web design", "Roofing", "Lawyer", "Catering", "IT support", "Realtor"];

  const sortHeader = (key: SortKey, label: string) => {
    const active = sort.key === key;
    return (
      <th aria-sort={active ? (sort.dir === 1 ? "ascending" : "descending") : "none"}>
        <button type="button" className={styles.sortBtn} data-active={active || undefined} onClick={() => setSort({ key, dir: active ? (sort.dir === 1 ? -1 : 1) : 1 })}>
          {label}
          <span aria-hidden>{active && sort.dir === -1 ? "↓" : "↑"}</span>
        </button>
      </th>
    );
  };

  return (
    <section className={styles.dir} aria-label={t("Member directory", "Directorio de miembros")}>
      <div className={styles.bar}>
        <label className={styles.search}>
          {DirIcon.search}
          <input
            type="search"
            aria-label={t("Search member businesses", "Buscar negocios miembros")}
            placeholder={t("Search businesses, services, or who you need…", "Buscar por negocio, servicio o necesidad…")}
            value={search}
            onChange={(e) => onSearch(e.target.value)}
          />
        </label>
        <select className={styles.select} aria-label={t("Filter by category", "Filtrar por categoría")} value={categoryFilter} onChange={(e) => onCategoryFilter(e.target.value)}>
          <option value="all">{t("All categories", "Todas las categorías")}</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {allowOffers && (
          <button type="button" className={styles.toggle} aria-pressed={offersOnly} onClick={() => setOffersOnly((v) => !v)}>
            {DirIcon.tag}{t("Offers only", "Solo ofertas")}
          </button>
        )}
      </div>
      <p className={styles.result} role="status">
        {visible.length} {offersOnly ? t(visible.length === 1 ? "member with an offer" : "members with offers", "con ofertas") : t(visible.length === 1 ? "member" : "members", visible.length === 1 ? "miembro" : "miembros")}
        {searching && visible.length > 0 && sort.key === "best" && <span> · {t("best matches first", "mejores coincidencias primero")}</span>}
        {searchInfo && searching && visible.length > 0 && searchInfo.corrected.length > 0 && (
          <span className={styles.hint}> · {t(`Close matches for ${quote(searchInfo.corrected)}`, `Coincidencias cercanas para ${quote(searchInfo.corrected)}`)}</span>
        )}
        {searchInfo && searching && visible.length > 0 && searchInfo.ignored.length > 0 && (
          <span className={styles.hint}> · {t(`No member mentions ${quote(searchInfo.ignored)}, so it was left out`, `Ningún miembro menciona ${quote(searchInfo.ignored)}`)}</span>
        )}
        {searchInfo && searching && visible.length > 0 && !searchInfo.exact && searchInfo.ignored.length === 0 && (
          <span className={styles.hint}> · {t("No member matches every word, so these are the closest", "Coincidencias más cercanas")}</span>
        )}
      </p>

      {visible.length > 0 ? (
        <div className={styles.tableWrap}>
          <table className={styles.table}>
            <thead>
              <tr>
                {sortHeader("name", t("Business", "Negocio"))}
                {sortHeader("category", t("Category", "Categoría"))}
                <th>{t("Contact", "Contacto")}</th>
                <th><span className={styles.srOnly}>{t("Actions", "Acciones")}</span></th>
              </tr>
            </thead>
            <tbody>
              {visible.map((b) => {
                const contact = contactOf(b);
                const category = directoryCategory(b.category);
                return (
                  <tr
                    key={b.id}
                    tabIndex={0}
                    aria-label={`${b.name}, ${category}`}
                    onClick={() => onOpenBusiness(b)}
                    onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); onOpenBusiness(b); } }}
                  >
                    <td>
                      <span className={styles.rowName}>
                        <BizLogo business={b} size="sm" />
                        <span className={styles.nameText}>
                          <b>{b.name}</b>
                          <small className={styles.subCat}>{category}</small>
                        </span>
                        {allowOffers && b.memberOffer && (
                          <span className={styles.offerTag} title={cleanOffer(b.memberOffer)}>{DirIcon.tag}{t("Offer", "Oferta")}</span>
                        )}
                      </span>
                    </td>
                    <td className={`${styles.dim} ${styles.catCell}`}>
                      {category}
                      {category !== b.category && <small className={styles.specialty}>{b.category}</small>}
                    </td>
                    <td className={`${styles.dim} ${styles.contactCell}`}>{contact?.name ?? "—"}</td>
                    <td className={styles.rowEnd}>
                      {canRefer(b) && (
                        <button type="button" className={styles.referSm} onClick={(e) => { e.stopPropagation(); onRefer(b); }} onKeyDown={(e) => e.stopPropagation()} aria-label={`${t("Refer to", "Referir a")} ${b.name}`}>
                          {DirIcon.referral}<span>{t("Refer", "Referir")}</span>
                        </button>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <div className={styles.empty}>
          <strong>
            {searching
              ? t(`No members match “${search.trim()}”${categoryFilter !== "all" ? ` in ${categoryFilter}` : ""}`, `Ningún miembro coincide con “${search.trim()}”`)
              : t("No members match", "Ningún miembro coincide")}
          </strong>
          {categoryFilter !== "all" && searching && (
            <button type="button" onClick={() => onCategoryFilter("all")}>{t("Search all categories", "Buscar en todas las categorías")}</button>
          )}
          {suggestions.length > 0 && (
            <div className={styles.suggest}>
              <span>{t("Try", "Prueba")}</span>
              {suggestions.map((q) => <button key={q} type="button" onClick={() => { onSearch(q); onCategoryFilter("all"); setOffersOnly(false); }}>{q}</button>)}
            </div>
          )}
          <button type="button" onClick={() => { onSearch(""); onCategoryFilter("all"); setOffersOnly(false); }}>{t("Clear filters", "Borrar filtros")}</button>
        </div>
      )}
    </section>
  );
}

/* --------------------------------------------------------------- profile */

export type ProfileTab = "about" | "team" | "posts" | "offer";

export function BusinessProfile({
  business,
  members,
  posts,
  onClose,
  onGiveReferral,
  initialTab = "about",
  spanish = false
}: {
  business: Business;
  members: Member[];
  posts: CommunityPost[];
  onClose: () => void;
  onGiveReferral?: () => void;
  initialTab?: ProfileTab;
  spanish?: boolean;
}) {
  const [tab, setTab] = useState<ProfileTab>(business.memberOffer || initialTab !== "offer" ? initialTab : "about");
  const [saved, toggleSaved] = useSaved();
  const t = (en: string, es: string) => (spanish ? es : en);
  const contact = members.find((m) => m.isOwner) ?? members[0];
  const services = business.servicesOffered.split(",").map((s) => s.trim()).filter(Boolean);
  const isSaved = saved.has(business.id);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  const tabs: Array<[ProfileTab, string, number?]> = [
    ["about", t("About", "Acerca de")],
    ["team", t("Team", "Equipo"), members.length],
    ["posts", t("Posts", "Publicaciones"), posts.length],
    ...(business.memberOffer ? ([["offer", t("Member offer", "Oferta")]] as Array<[ProfileTab, string]>) : [])
  ];

  return (
    <div className={styles.profileLayer} onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className={styles.profile} role="dialog" aria-modal="true" aria-labelledby="business-name">
        <div className={styles.profileCover} style={coverFor(business.category)}>
          <button type="button" className={styles.profileClose} onClick={onClose} aria-label={t("Close business profile", "Cerrar perfil del negocio")}>{DirIcon.close}</button>
        </div>
        <div className={styles.profileHead}>
          <BizLogo business={business} size="lg" />
          <div className={styles.profileName}>
            <h3 id="business-name">
              {business.name}
              <span className={styles.verified} aria-label={t("SBRA member", "Miembro")}>{DirIcon.check}</span>
            </h3>
            <p>{directoryCategory(business.category)} · {business.city}</p>
          </div>
        </div>

        <div className={styles.profileActions}>
          {onGiveReferral && (
            <button type="button" className={styles.primary} onClick={onGiveReferral}>{DirIcon.referral}{t("Give a referral", "Dar un referido")}</button>
          )}
          {business.website && (
            <a className={styles.secondary} href={business.website} target="_blank" rel="noreferrer">{DirIcon.globe}{t("Website", "Sitio web")}</a>
          )}
          {contact?.phone && <a className={styles.secondary} href={`tel:${contact.phone.replace(/[^\d+]/g, "")}`}>{DirIcon.phone}{t("Call", "Llamar")}</a>}
          {contact?.email && <a className={styles.secondary} href={`mailto:${contact.email}`}>{DirIcon.mail}{t("Email", "Correo")}</a>}
          <button type="button" className={styles.secondary} data-on={isSaved || undefined} aria-pressed={isSaved} onClick={() => toggleSaved(business.id)}>
            {DirIcon.bookmark}
            {isSaved ? t("Saved", "Guardado") : t("Save", "Guardar")}
          </button>
        </div>

        <div className={styles.profileTabs} role="tablist">
          {tabs.map(([key, label, n]) => (
            <button key={key} type="button" role="tab" aria-selected={tab === key} onClick={() => setTab(key)}>
              {label}
              {n ? <span>{n}</span> : null}
            </button>
          ))}
        </div>

        <div className={styles.profileBody}>
          {tab === "about" && (
            <>
              <p className={styles.bio}>{business.description}</p>
              {services.length > 0 && (
                <div className={styles.block}>
                  <h4>{t("Services", "Servicios")}</h4>
                  <div className={styles.serviceChips}>{services.map((s) => <span key={s}>{s}</span>)}</div>
                </div>
              )}
              <div className={styles.block}>
                <h4>{t("Great referrals for them", "Referidos ideales")}</h4>
                <p>{business.referralsWanted || t("Open to all introductions.", "Abierto a nuevas conexiones.")}</p>
              </div>
              {(business.address || business.city) && (
                <p className={styles.where}>{DirIcon.pin}{[business.address, business.city].filter(Boolean).join(", ")}</p>
              )}
            </>
          )}

          {tab === "team" && (
            <ul className={styles.team}>
              {members.map((m) => (
                <li key={m.id}>
                  <span className={styles.faceLg}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {m.photo ? <img src={m.photo} alt="" /> : initials(m.name)}
                  </span>
                  <div>
                    <strong>
                      {m.name}
                      {m.isOwner && <span className={styles.owner}>{t("Owner", "Dueño")}</span>}
                    </strong>
                    <small>{m.title}</small>
                    {m.bio && <p>{m.bio}</p>}
                    <span className={styles.teamContact}>
                      {m.email && <a href={`mailto:${m.email}`}>{m.email}</a>}
                      {m.phone && <span>{m.phone}</span>}
                    </span>
                  </div>
                </li>
              ))}
              {members.length === 0 && <p className={styles.muted}>{t("No team members listed yet.", "No hay miembros disponibles.")}</p>}
            </ul>
          )}

          {tab === "posts" && (
            <div className={styles.posts}>
              {posts.map((p) => {
                const photo = p.attachments?.find((a) => a.kind === "image" && a.url);
                return (
                  <article key={p.id} className={styles.miniPost}>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    {photo && <img src={photo.url} alt={photo.name} />}
                    <div>
                      <small>{p.category} · {p.timeAgo}</small>
                      <p>{p.body}</p>
                      {p.note && <em>{p.note}</em>}
                    </div>
                  </article>
                );
              })}
              {posts.length === 0 && <p className={styles.muted}>{t("No posts on SBRA Live yet.", "Aún no hay publicaciones.")}</p>}
            </div>
          )}

          {tab === "offer" && business.memberOffer && (
            <div className={styles.offerCard}>
              <span>{DirIcon.tag}{t("Member savings", "Ahorro para miembros")}</span>
              <p>{cleanOffer(business.memberOffer)}</p>
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
