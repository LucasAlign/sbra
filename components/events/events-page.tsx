"use client";

import { useEffect, useMemo, useState } from "react";
import type { CommunityEvent, EventType, Member, Rsvp, RsvpStatus } from "@/lib/types";
import { eventTypeLabels } from "@/lib/types";
import { initials } from "@/lib/seed-data";
import styles from "./events-page.module.css";

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  plus: <svg viewBox="0 0 24 24" {...ico}><path d="M12 5v14M5 12h14" /></svg>,
  clock: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>,
  pin: <svg viewBox="0 0 24 24" {...ico}><path d="M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11z" /><circle cx="12" cy="10" r="2.3" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m6 9 6 6 6-6" /></svg>,
  cal: <svg viewBox="0 0 24 24" {...ico}><rect x="4" y="5.5" width="16" height="14" rx="2.5" /><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4" /></svg>,
  check: <svg viewBox="0 0 24 24" {...ico}><path d="m6 12.5 4 4 8-9" /></svg>,
  repeat: <svg viewBox="0 0 24 24" {...ico}><path d="M17 3.5 20 6.5l-3 3" /><path d="M4 12V10a3.5 3.5 0 0 1 3.5-3.5H20M7 20.5 4 17.5l3-3" /><path d="M20 12v2a3.5 3.5 0 0 1-3.5 3.5H4" /></svg>
};

const TYPE_ACCENT: Record<EventType, string> = {
  breakfast_club: "#f7d744",
  mingle: "#ff6b70",
  ribbon_cutting: "#8fc4f0",
  workshop: "#c9cfd7",
  seminar: "#b9a6ff",
  pitch: "#ffa65c",
  huddle: "#8fe0a8"
};

const STATUS_TEXT: Record<RsvpStatus, string> = { going: "Going", maybe: "Maybe", declined: "Can't go" };
const STATUSES: RsvpStatus[] = ["going", "maybe", "declined"];
const HOUR = 60 * 60 * 1000;

type Scope = "upcoming" | "mine" | "past";

function eventEnd(e: CommunityEvent) {
  return e.endsAt ?? e.startsAt + 3 * HOUR;
}

function timeRange(e: CommunityEvent) {
  const t = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  return e.endsAt ? `${t(e.startsAt)} – ${t(e.endsAt)}` : t(e.startsAt);
}

function relativeDay(ms: number) {
  const day = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const diff = Math.round((day(new Date(ms)) - day(new Date())) / 86400000);
  if (diff === 0) return "Today";
  if (diff === 1) return "Tomorrow";
  if (diff > 1 && diff < 7) return new Date(ms).toLocaleDateString(undefined, { weekday: "long" });
  return null;
}

function calendarUrl(e: CommunityEvent) {
  const fmt = (ms: number) => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: e.title,
    dates: `${fmt(e.startsAt)}/${fmt(eventEnd(e))}`,
    details: e.description,
    location: [e.venueName, e.venueAddress].filter(Boolean).join(", ")
  });
  return `https://calendar.google.com/calendar/render?${params}`;
}

export function EventsPage({
  events,
  rsvps,
  memberById,
  currentMemberId,
  canCreate,
  onCreate,
  onRsvp,
  onToggleCheckIn,
  initialScope
}: {
  events: CommunityEvent[];
  rsvps: Rsvp[];
  memberById: Map<string, Member>;
  currentMemberId: string;
  canCreate: boolean;
  onCreate: () => void;
  onRsvp: (eventId: string, status: RsvpStatus) => void;
  onToggleCheckIn: (eventId: string) => void;
  initialScope?: string;
}) {
  const asScope = (value?: string) => (value === "upcoming" || value === "mine" || value === "past" ? value : undefined);
  const [scope, setScope] = useState<Scope>(asScope(initialScope) ?? "upcoming");
  useEffect(() => {
    const next = asScope(initialScope);
    if (next) setScope(next);
  }, [initialScope]);
  const [type, setType] = useState<EventType | "all">("all");
  const [open, setOpen] = useState<string | null>(null);
  const now = Date.now();

  const byEvent = useMemo(() => {
    const map = new Map<string, Rsvp[]>();
    for (const r of rsvps) map.set(r.eventId, [...(map.get(r.eventId) ?? []), r]);
    return map;
  }, [rsvps]);

  const upcoming = events.filter((e) => eventEnd(e) >= now).sort((a, b) => a.startsAt - b.startsAt);
  const past = events.filter((e) => eventEnd(e) < now).sort((a, b) => b.startsAt - a.startsAt);
  const mine = upcoming.filter((e) => byEvent.get(e.id)?.some((r) => r.memberId === currentMemberId && r.status !== "declined"));

  const pool = scope === "past" ? past : scope === "mine" ? mine : upcoming;
  const types = [...new Set(pool.map((e) => e.type))];
  const shown = pool.filter((e) => type === "all" || e.type === type);

  const groups: { label: string; items: CommunityEvent[] }[] = [];
  for (const e of shown) {
    const label = new Date(e.startsAt).toLocaleDateString(undefined, { month: "long", year: "numeric" });
    const g = groups[groups.length - 1];
    if (g?.label === label) g.items.push(e);
    else groups.push({ label, items: [e] });
  }

  const scopes: { id: Scope; label: string; count: number }[] = [
    { id: "upcoming", label: "Upcoming", count: upcoming.length },
    { id: "mine", label: "Your RSVPs", count: mine.length },
    { id: "past", label: "Past", count: past.length }
  ];

  return (
    <div className={styles.page}>
      <header className={styles.top}>
        <p className={styles.sub}>Breakfast Referral Club, Mingles, ribbon-cuttings and workshops. RSVP right from the list.</p>
        <button type="button" className={styles.primary} onClick={onCreate}>
          {Icon.plus}{canCreate ? "Create event" : "Propose an event"}
        </button>
      </header>

      <div className={styles.filters}>
        <div className={styles.seg} role="tablist" aria-label="Which events">
          {scopes.map((s) => (
            <button key={s.id} type="button" role="tab" aria-selected={scope === s.id}
              onClick={() => { setScope(s.id); setType("all"); }}>
              {s.label}<span>{s.count}</span>
            </button>
          ))}
        </div>
        {types.length > 1 && (
          <div className={styles.chips}>
            <button type="button" aria-pressed={type === "all"} onClick={() => setType("all")}>All</button>
            {types.map((t) => (
              <button key={t} type="button" aria-pressed={type === t} onClick={() => setType(t)}
                style={{ ["--accent" as string]: TYPE_ACCENT[t] }}>
                <i className={styles.dot} />{eventTypeLabels[t]}
              </button>
            ))}
          </div>
        )}
      </div>

      {groups.length ? groups.map((g) => (
        <section key={g.label} className={styles.group} aria-label={g.label}>
          <h4>{g.label}</h4>
          <ul className={styles.list}>
            {g.items.map((e) => {
              const list = byEvent.get(e.id) ?? [];
              const my = list.find((r) => r.memberId === currentMemberId);
              const going = list.filter((r) => r.status === "going");
              const maybe = list.filter((r) => r.status === "maybe").length;
              const canceled = e.status === "canceled";
              const isPast = eventEnd(e) < now;
              const live = !canceled && my?.status === "going" && now >= e.startsAt - HOUR && now <= eventEnd(e);
              const full = Boolean(e.capacity && going.length >= e.capacity);
              const host = e.hostMemberId ? memberById.get(e.hostMemberId) : undefined;
              const expanded = open === e.id;
              const d = new Date(e.startsAt);
              const rel = relativeDay(e.startsAt);

              return (
                <li key={e.id} className={styles.item} data-canceled={canceled || undefined} data-open={expanded || undefined}
                  style={{ ["--accent" as string]: TYPE_ACCENT[e.type] }}>
                  <div className={styles.row}>
                    <button type="button" className={styles.main} aria-expanded={expanded} aria-controls={`ev-${e.id}`}
                      onClick={() => setOpen(expanded ? null : e.id)}>
                      <span className={styles.date} data-soon={rel ? true : undefined}>
                        <small>{d.toLocaleDateString(undefined, { month: "short" })}</small>
                        <b>{d.getDate()}</b>
                        <small>{d.toLocaleDateString(undefined, { weekday: "short" })}</small>
                      </span>
                      <span className={styles.text}>
                        <span className={styles.kicker}>
                          <i className={styles.dot} />{eventTypeLabels[e.type]}
                          {e.recurrence !== "none" && <em>{Icon.repeat}{e.recurrence}</em>}
                          {canceled && <em className={styles.cancel}>Canceled</em>}
                          {rel && !canceled && !isPast && <em className={styles.soon}>{rel}</em>}
                        </span>
                        <b>{e.title}</b>
                        <small>
                          <span>{Icon.clock}{timeRange(e)}</span>
                          <span>{Icon.pin}{e.venueName}</span>
                        </small>
                      </span>
                      <span className={styles.who}>
                        <span className={styles.faces} aria-hidden>
                          {going.slice(0, 3).map((r) => {
                            const m = memberById.get(r.memberId);
                            return <span key={r.memberId}>{m?.photo ? <img src={m.photo} alt="" /> : initials(m?.name ?? "?")}</span>;
                          })}
                        </span>
                        <small>{going.length} going{e.capacity ? ` / ${e.capacity}` : ""}</small>
                      </span>
                      <span className={styles.price}>{e.cost > 0 ? `$${e.cost}` : "Free"}</span>
                      <span className={styles.caret} aria-hidden>{Icon.chevron}</span>
                    </button>

                    {!canceled && !isPast && (
                      <div className={styles.rsvp} role="group" aria-label={`RSVP to ${e.title}`}>
                        {STATUSES.map((s) => (
                          <button key={s} type="button" aria-pressed={my?.status === s} data-status={s}
                            disabled={s === "going" && full && my?.status !== "going"}
                            onClick={() => onRsvp(e.id, s)}>
                            {STATUS_TEXT[s]}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  {live && (
                    <button type="button" className={styles.checkin} aria-pressed={my?.checkedIn} onClick={() => onToggleCheckIn(e.id)}>
                      {my?.checkedIn ? <>{Icon.check}Checked in</> : "Happening now · Check in"}
                    </button>
                  )}

                  {expanded && (
                    <div id={`ev-${e.id}`} className={styles.details}>
                      <p>{e.description || "Details coming soon."}</p>
                      <dl>
                        <div><dt>When</dt><dd>{d.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })} · {timeRange(e)}</dd></div>
                        <div><dt>Where</dt><dd>{e.venueName}{e.venueAddress && <><br /><a href={`https://maps.google.com/?q=${encodeURIComponent(e.venueAddress)}`} target="_blank" rel="noreferrer">{e.venueAddress}</a></>}</dd></div>
                        <div><dt>Cost</dt><dd>{e.cost > 0 ? `$${e.cost} per person` : "Free for members"}</dd></div>
                        {host && <div><dt>Host</dt><dd>{host.name}</dd></div>}
                        <div><dt>Attendance</dt><dd>{going.length} going · {maybe} maybe{e.capacity ? ` · ${Math.max(e.capacity - going.length, 0)} spots left` : ""}</dd></div>
                      </dl>
                      {canceled ? (
                        <p className={styles.cancelNote} role="status">This event was canceled. RSVP changes are unavailable.</p>
                      ) : !isPast && (
                        <a className={styles.secondary} href={calendarUrl(e)} target="_blank" rel="noreferrer">{Icon.cal}Add to calendar</a>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        </section>
      )) : (
        <div className={styles.empty}>
          <p>{scope === "mine" ? "You haven't RSVP'd to anything yet." : scope === "past" ? "No past events yet." : "No upcoming events yet."}</p>
          {scope === "mine" && <button type="button" className={styles.primary} onClick={() => setScope("upcoming")}>Browse upcoming</button>}
        </div>
      )}
    </div>
  );
}
