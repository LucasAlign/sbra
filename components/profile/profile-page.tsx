"use client";

import type { Business, CommunityEvent, Member } from "@/lib/types";
import { initials } from "@/lib/seed-data";
import { BizLogo, cleanOffer } from "@/components/directory/member-directory";
import styles from "./profile-page.module.css";

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  edit: <svg viewBox="0 0 24 24" {...ico}><path d="M4 20h4L19 9l-4-4L4 16z" /><path d="m13.5 6.5 4 4" /></svg>,
  store: <svg viewBox="0 0 24 24" {...ico}><path d="M4 9.5 5.5 4h13L20 9.5M4 9.5h16M4 9.5a2.7 2.7 0 0 0 5.3 0 2.7 2.7 0 0 0 5.4 0 2.7 2.7 0 0 0 5.3 0M5.5 12v8h13v-8M10 20v-5h4v5" /></svg>,
  mail: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4 7 8 6 8-6" /></svg>,
  phone: <svg viewBox="0 0 24 24" {...ico}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1z" /></svg>,
  check: <svg viewBox="0 0 24 24" {...ico}><path d="m6 12.5 4 4 8-9" /></svg>,
  plus: <svg viewBox="0 0 24 24" {...ico}><path d="M12 5v14M5 12h14" /></svg>,
  tag: <svg viewBox="0 0 24 24" {...ico}><path d="M3.5 12.5V4.5h8l9 9-8 8z" /><circle cx="8" cy="9" r="1.4" /></svg>,
  out: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m9 6 6 6-6 6" /></svg>
};

export type ProfileStats = { given: number; received: number; won: number; posts: number };

export function ProfilePage({
  member,
  business,
  tierLabel,
  stats,
  upcoming,
  onEdit,
  onOpenBusiness,
  onGo,
  onSignOut
}: {
  member?: Member;
  business?: Business;
  tierLabel?: string;
  stats: ProfileStats;
  upcoming: CommunityEvent[];
  onEdit: () => void;
  onOpenBusiness?: () => void;
  onGo: (view: "referrals" | "community" | "events") => void;
  onSignOut: () => void;
}) {
  if (!member) {
    return (
      <div className={styles.page}>
        <section className={styles.card}><h3>No profile yet</h3><p className={styles.muted}>Sign in as a member to see your profile.</p></section>
      </div>
    );
  }

  const checklist = [
    { label: "Name & title", done: Boolean(member.name.trim() && member.title.trim()) },
    { label: "Email", done: Boolean(member.email.trim()) },
    { label: "Phone", done: Boolean(member.phone.trim()) },
    { label: "Short bio", done: Boolean(member.bio.trim()) },
    { label: "Services you offer", done: Boolean(business?.servicesOffered?.trim()) },
    { label: "Referrals you want", done: Boolean(business?.referralsWanted?.trim()) }
  ];
  const pct = Math.round((checklist.filter((c) => c.done).length / checklist.length) * 100);
  const services = (business?.servicesOffered ?? "").split(",").map((s) => s.trim()).filter(Boolean);

  return (
    <div className={styles.page}>
      {/* ------------------------------------------------ identity */}
      <section className={styles.hero}>
        <div className={styles.cover} aria-hidden />
        <div className={styles.head}>
          <span className={styles.avatar}>
            {member.photo ? <img src={member.photo} alt="" /> : initials(member.name)}
          </span>
          <div className={styles.who}>
            <h3>{member.name}</h3>
            <p>{[member.title, business?.name].filter(Boolean).join(" · ")}</p>
            <div className={styles.tags}>
              {member.isOwner && <span>Owner</span>}
              {business && <span>{business.category}</span>}
              {tierLabel && <span>{tierLabel}</span>}
            </div>
          </div>
          <div className={styles.actions}>
            <button type="button" className={styles.primary} onClick={onEdit}>{Icon.edit}Edit profile</button>
            {onOpenBusiness && <button type="button" className={styles.secondary} onClick={onOpenBusiness}>{Icon.store}Business page</button>}
          </div>
        </div>
        {member.bio && <p className={styles.bio}>{member.bio}</p>}
        <div className={styles.contact}>
          {member.email && <a href={`mailto:${member.email}`}>{Icon.mail}{member.email}</a>}
          {member.phone && <a href={`tel:${member.phone.replace(/[^\d+]/g, "")}`}>{Icon.phone}{member.phone}</a>}
        </div>
      </section>

      {/* ------------------------------------------------ activity */}
      <section className={styles.stats} aria-label="Your activity">
        <button type="button" onClick={() => onGo("referrals")}><b>{stats.given}</b><span>Referrals given</span></button>
        <button type="button" onClick={() => onGo("referrals")}><b>{stats.received}</b><span>Received</span></button>
        <button type="button" onClick={() => onGo("referrals")}><b>{stats.won}</b><span>Closed won</span></button>
        <button type="button" onClick={() => onGo("community")}><b>{stats.posts}</b><span>Posts</span></button>
      </section>

      <div className={styles.split}>
        {/* ------------------------------------------------ strength */}
        <section className={styles.card} aria-labelledby="strength-h">
          <header className={styles.cardHead}>
            <h3 id="strength-h">Profile strength</h3>
            <span className={styles.ring} style={{ ["--pct" as string]: `${pct * 3.6}deg` }}><span>{pct}%</span></span>
          </header>
          <ul className={styles.checklist}>
            {checklist.map((c) => (
              <li key={c.label} data-done={c.done || undefined}>
                <span className={styles.tick}>{c.done ? Icon.check : Icon.plus}</span>
                {c.done ? c.label : <button type="button" onClick={onEdit}>Add {c.label.toLowerCase()}</button>}
              </li>
            ))}
          </ul>
          {pct < 100 && <p className={styles.muted}>A complete profile tells members exactly when to send you business.</p>}
        </section>

        {/* ------------------------------------------------ upcoming */}
        <section className={styles.card} aria-labelledby="up-h">
          <header className={styles.cardHead}>
            <h3 id="up-h">You&apos;re going</h3>
            <button type="button" className={styles.link} onClick={() => onGo("events")}>All events {Icon.chevron}</button>
          </header>
          {upcoming.length ? (
            <ul className={styles.events}>
              {upcoming.map((e) => {
                const d = new Date(e.startsAt);
                return (
                  <li key={e.id}>
                    <span className={styles.date}>
                      <small>{d.toLocaleDateString(undefined, { month: "short" })}</small>
                      <b>{d.getDate()}</b>
                    </span>
                    <span className={styles.eventText}>
                      <b>{e.title}</b>
                      <small>{d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })} · {e.venueName}</small>
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className={styles.muted}>No RSVPs yet. Mingles and Breakfast Club are the fastest way to meet members.</p>
          )}
        </section>
      </div>

      {/* ------------------------------------------------ business */}
      {business && (
        <section className={styles.card} aria-labelledby="biz-h">
          <header className={styles.cardHead}>
            <div className={styles.bizHead}>
              <BizLogo business={business} size="md" />
              <div>
                <h3 id="biz-h">{business.name}</h3>
                <p className={styles.muted}>{business.category}</p>
              </div>
            </div>
            {onOpenBusiness && <button type="button" className={styles.link} onClick={onOpenBusiness}>View as members see it {Icon.chevron}</button>}
          </header>
          <div className={styles.bizGrid}>
            <div>
              <h4>Services</h4>
              {services.length ? <div className={styles.chips}>{services.map((s) => <span key={s}>{s}</span>)}</div> : <p className={styles.muted}>Not added yet.</p>}
            </div>
            <div>
              <h4>Great referrals for you</h4>
              <p>{business.referralsWanted || <span className={styles.muted}>Not added yet.</span>}</p>
            </div>
          </div>
          <div className={styles.offer}>
            <span className={styles.offerIcon}>{Icon.tag}</span>
            <div>
              <h4>Your member offer</h4>
              <p>{business.memberOffer ? cleanOffer(business.memberOffer) : "You don't have an offer yet. Members with offers show up in Instant Savings."}</p>
            </div>
            <a className={styles.secondary} href="https://www.sbrassociation.com/show-us-your-discount" target="_blank" rel="noreferrer">
              {business.memberOffer ? "Update offer" : "Add an offer"}{Icon.out}
            </a>
          </div>
        </section>
      )}

      <button type="button" className={styles.signOut} onClick={onSignOut}>Sign out</button>
    </div>
  );
}
