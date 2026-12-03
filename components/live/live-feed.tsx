"use client";

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Business, Comment, CommunityEvent, CommunityPost, PostAttachment, Reaction, ReactionType, Referral } from "@/lib/types";
import { postCategories } from "@/lib/types";
import { initials } from "@/lib/seed-data";
import { SbraMark } from "../launch/sbra-mark";
import styles from "./live-feed.module.css";

/* ------------------------------------------------------------------ icons */

const ico = { fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" } as const;
const Icon = {
  search: <svg viewBox="0 0 24 24" {...ico}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>,
  referral: <svg viewBox="0 0 24 24" {...ico}><path d="M7 17 17 7M9 7h8v8" /></svg>,
  events: <svg viewBox="0 0 24 24" {...ico}><rect x="3.5" y="5" width="17" height="15" rx="3" /><path d="M8 3v4M16 3v4M3.5 10h17" /></svg>,
  tools: <svg viewBox="0 0 24 24" {...ico}><path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L4 16.8 7.2 20l5.3-5.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.5-.6-.6-2.5z" /></svg>,
  photo: <svg viewBox="0 0 24 24" {...ico}><rect x="3" y="5" width="18" height="14" rx="3" /><circle cx="9" cy="10" r="1.8" /><path d="m21 16-5-5-8 8" /></svg>,
  trophy: <svg viewBox="0 0 24 24" {...ico}><path d="M8 4h8v5a4 4 0 0 1-8 0zM8 6H4.5a3 3 0 0 0 3.5 4M16 6h3.5a3 3 0 0 1-3.5 4M12 13v4M8.5 20h7" /></svg>,
  mic: <svg viewBox="0 0 24 24" {...ico}><rect x="9" y="3" width="6" height="11" rx="3" /><path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" /></svg>,
  ask: <svg viewBox="0 0 24 24" {...ico}><path d="M4 5h16v11H9l-5 4z" /><path d="M10 9a2 2 0 1 1 2.5 1.9c-.5.2-.5.6-.5 1.1" /></svg>,
  heart: <svg viewBox="0 0 24 24" {...ico}><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z" /></svg>,
  comment: <svg viewBox="0 0 24 24" {...ico}><path d="M20 12a8 8 0 0 1-11.6 7.1L4 20l1-4.1A8 8 0 1 1 20 12z" /></svg>,
  share: <svg viewBox="0 0 24 24" {...ico}><path d="M21 3 10 14M21 3l-7 18-4-7-7-4z" /></svg>,
  bookmark: <svg viewBox="0 0 24 24" {...ico}><path d="M6 3.5h12v17l-6-4.2-6 4.2z" /></svg>,
  more: <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="5" cy="12" r="1.7" /><circle cx="12" cy="12" r="1.7" /><circle cx="19" cy="12" r="1.7" /></svg>,
  info: <svg viewBox="0 0 24 24" {...ico}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>,
  plus: <svg viewBox="0 0 24 24" {...ico}><path d="M12 5v14M5 12h14" /></svg>,
  close: <svg viewBox="0 0 24 24" {...ico}><path d="M6 6l12 12M18 6 6 18" /></svg>,
  chevron: <svg viewBox="0 0 24 24" {...ico}><path d="m9 6 6 6-6 6" /></svg>,
  paperclip: <svg viewBox="0 0 24 24" {...ico}><path d="m20 11.5-8.3 8.3a5 5 0 0 1-7.1-7.1l8.5-8.5a3.3 3.3 0 0 1 4.7 4.7l-8.4 8.4a1.7 1.7 0 0 1-2.4-2.4l7.7-7.7" /></svg>
};

const REACTIONS: Array<{ type: ReactionType; emoji: string; label: string }> = [
  { type: "celebrate", emoji: "❤️", label: "Celebrate" },
  { type: "support", emoji: "👏", label: "Support" },
  { type: "insightful", emoji: "💡", label: "Insightful" }
];
const reactionOf = (type: ReactionType) => REACTIONS.find((r) => r.type === type) ?? REACTIONS[0];

const FILTERS = [
  { key: "all", label: "For you" },
  { key: "Win", label: "Wins" },
  { key: "The Pitch", label: "The Pitch" },
  { key: "Question", label: "Questions" },
  { key: "Announcement", label: "Announcements" },
  { key: "saved", label: "Saved" }
] as const;
type FilterKey = (typeof FILTERS)[number]["key"];

const SAVED_KEY = "sbra.app.savedPosts";
const SEEN_KEY = "sbra.app.seenStories";

function useStoredSet(key: string) {
  const [set, setSet] = useState<Set<string>>(() => new Set());
  useEffect(() => {
    try {
      setSet(new Set(JSON.parse(window.localStorage.getItem(key) ?? "[]") as string[]));
    } catch {
      /* ignore */
    }
  }, [key]);
  const toggle = useCallback(
    (id: string, on?: boolean) =>
      setSet((current) => {
        const want = on ?? !current.has(id);
        if (want === current.has(id)) return current;
        const next = new Set(current);
        if (want) next.add(id);
        else next.delete(id);
        try {
          window.localStorage.setItem(key, JSON.stringify([...next]));
        } catch {
          /* ignore */
        }
        return next;
      }),
    [key]
  );
  return [set, toggle] as const;
}

const images = (post: CommunityPost) => (post.attachments ?? []).filter((a) => a.kind === "image" && a.url);
const toneClass = (tone: string) => styles[`tone_${tone}`] ?? "";

/* ------------------------------------------------------------- the view */

export type LiveFeedProps = {
  posts: CommunityPost[];
  events: CommunityEvent[];
  referrals: Referral[];
  businesses: Business[];
  reactions: Reaction[];
  comments: Comment[];
  currentMemberId: string;
  currentName: string;
  currentBusiness?: string;
  openComments: string[];
  commentDrafts: Record<string, string>;
  composerOpen: boolean;
  postDraft: string;
  postCategory: string;
  attachments: PostAttachment[];
  myRsvpFor: (eventId: string) => string | null;
  onOpenComposer: (category?: string) => void;
  onPostDraft: (value: string) => void;
  onPostCategory: (value: string) => void;
  onAddFiles: (files: FileList | null) => void;
  onRemoveAttachment: (id: string) => void;
  onCreatePost: () => void;
  onCancelPost: () => void;
  onReact: (postId: string, type: ReactionType) => void;
  onToggleCommentThread: (postId: string) => void;
  onCommentDraft: (postId: string, value: string) => void;
  onAddComment: (postId: string) => void;
  onFindMember: () => void;
  onGiveReferral: () => void;
  onViewEvents: () => void;
  onViewReferrals: () => void;
  onOpenTools: () => void;
  onOpenBusiness: (business: Business) => void;
};

export function LiveFeed(props: LiveFeedProps) {
  const { posts, reactions, comments, currentMemberId } = props;
  const [filter, setFilter] = useState<FilterKey>("all");
  const [saved, toggleSaved] = useStoredSet(SAVED_KEY);
  const [seen, markSeen] = useStoredSet(SEEN_KEY);
  const [story, setStory] = useState<number | null>(null);
  const [toast, setToast] = useState("");
  const fileRef = useRef<HTMLInputElement>(null);
  const storyCount = useRef(0);
  const goToStory = useCallback((i: number) => setStory(i < 0 || i >= storyCount.current ? null : i), []);
  const closeStory = useCallback(() => setStory(null), []);
  const seeStory = useCallback((id: string) => markSeen(id, true), [markSeen]);

  useEffect(() => {
    if (!toast) return;
    const t = window.setTimeout(() => setToast(""), 2200);
    return () => window.clearTimeout(t);
  }, [toast]);

  const nextEvent = useMemo(
    () => props.events.filter((e) => e.startsAt > Date.now() && e.status !== "canceled").sort((a, b) => a.startsAt - b.startsAt)[0],
    [props.events]
  );

  // Stories: the next event, then one story per member with a photo post.
  const stories = useMemo(() => {
    const list: Story[] = [];
    if (nextEvent) list.push({ id: `event-${nextEvent.id}`, kind: "event", name: "Next event", event: nextEvent });
    const byAuthor = new Set<string>();
    for (const post of posts) {
      const photo = images(post)[0];
      if (!photo || byAuthor.has(post.author)) continue;
      byAuthor.add(post.author);
      list.push({ id: `post-${post.id}`, kind: "post", name: post.author.split(" ")[0], post, photo });
    }
    return list;
  }, [posts, nextEvent]);

  storyCount.current = stories.length;

  const visible = useMemo(() => {
    if (filter === "all") return posts;
    if (filter === "saved") return posts.filter((p) => saved.has(p.id));
    return posts.filter((p) => p.category === filter);
  }, [posts, filter, saved]);

  const membersToMeet = useMemo(() => {
    const day = Math.floor(Date.now() / 86_400_000);
    const pool = props.businesses.filter((b) => b.name);
    if (!pool.length) return [];
    return [0, 1, 2].map((i) => pool[(day * 7 + i * 13) % pool.length]).filter((b, i, arr) => arr.indexOf(b) === i);
  }, [props.businesses]);

  const pending = props.referrals.filter((r) => r.receiverId === currentMemberId && r.status === "sent").length;

  async function share(post: CommunityPost) {
    const url = `${window.location.origin}${window.location.pathname}#view=community&post=${encodeURIComponent(post.id)}`;
    try {
      if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
        await navigator.share({ title: `${post.author} on SBRA Live`, text: post.body.slice(0, 120), url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setToast("Link copied");
    } catch {
      setToast("Couldn't copy the link");
    }
  }

  const firstName = props.currentName.split(" ")[0] || "there";

  return (
    <div className={styles.live}>
      <nav className={styles.quick} aria-label="Quick actions">
        <QuickAction icon={Icon.search} label="Find a member" hint="Search businesses and services" onClick={props.onFindMember} />
        <QuickAction icon={Icon.referral} label="Give a referral" hint="Connect a lead with a member" onClick={props.onGiveReferral} />
        <QuickAction icon={Icon.events} label="View events" hint="RSVP to upcoming gatherings" onClick={props.onViewEvents} />
        <QuickAction icon={Icon.tools} label="Tools" hint="Invoices, pricing, CRM and more" onClick={props.onOpenTools} />
      </nav>

      <div className={styles.layout}>
        <div className={styles.feed}>
          {/* Stories */}
          <section className={styles.stories} aria-label="Stories">
            <button type="button" className={styles.story} onClick={() => props.onOpenComposer("Win")}>
              <span className={`${styles.storyRing} ${styles.storyMine}`}>
                <span className={styles.storyFace}>{initials(props.currentName || "SB")}</span>
                <span className={styles.storyAdd}>{Icon.plus}</span>
              </span>
              <span className={styles.storyName}>Your post</span>
            </button>
            {stories.map((s, i) => (
              <button
                key={s.id}
                type="button"
                className={styles.story}
                onClick={() => setStory(i)}
                aria-label={s.kind === "event" ? `Story: next event, ${s.event.title}` : `Story from ${s.post.author}`}
              >
                <span className={`${styles.storyRing} ${seen.has(s.id) ? styles.storySeen : ""}`}>
                  {s.kind === "event" ? (
                    <span className={`${styles.storyFace} ${styles.storyEvent}`}>
                      <small>{new Date(s.event.startsAt).toLocaleDateString("en-US", { month: "short" })}</small>
                      <b>{new Date(s.event.startsAt).getDate()}</b>
                    </span>
                  ) : (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img className={styles.storyFace} src={s.photo.url} alt="" />
                  )}
                </span>
                <span className={styles.storyName}>{s.name}</span>
              </button>
            ))}
          </section>

          {/* Composer */}
          <section className={styles.card + " " + styles.composer} aria-label="Create a post">
            <div className={styles.composerTop}>
              <span className={styles.avatar}>{initials(props.currentName || "SB")}</span>
              {props.composerOpen ? (
                <textarea
                  aria-label="New community post"
                  autoFocus
                  className={styles.composerText}
                  placeholder={`What's happening${props.currentBusiness ? ` at ${props.currentBusiness}` : ""}, ${firstName}?`}
                  value={props.postDraft}
                  onChange={(e) => props.onPostDraft(e.target.value)}
                />
              ) : (
                <button type="button" className={styles.composerPrompt} onClick={() => props.onOpenComposer()}>
                  What's happening{props.currentBusiness ? ` at ${props.currentBusiness}` : ""}, {firstName}?
                </button>
              )}
            </div>

            {props.composerOpen && props.attachments.length > 0 && (
              <div className={styles.drafts}>
                {props.attachments.map((a) => (
                  <div key={a.id} className={styles.draft}>
                    {a.kind === "image" && a.url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={a.url} alt={a.name} />
                    ) : (
                      <span className={styles.draftFile}>{Icon.paperclip}{a.name}</span>
                    )}
                    <button type="button" onClick={() => props.onRemoveAttachment(a.id)} aria-label={`Remove ${a.name}`}>{Icon.close}</button>
                  </div>
                ))}
              </div>
            )}

            {props.composerOpen && (
              <div className={styles.composerCats} role="group" aria-label="Category">
                {postCategories.map((c) => (
                  <button key={c} type="button" aria-pressed={props.postCategory === c} onClick={() => props.onPostCategory(c)}>{c}</button>
                ))}
              </div>
            )}

            <div className={styles.composerBar}>
              <button type="button" onClick={() => fileRef.current?.click()}><span className={styles.green}>{Icon.photo}</span>Photo</button>
              <button type="button" onClick={() => props.onOpenComposer("Win")}><span className={styles.gold}>{Icon.trophy}</span>Win</button>
              <button type="button" onClick={() => props.onOpenComposer("The Pitch")}><span className={styles.red}>{Icon.mic}</span>Pitch</button>
              <button type="button" onClick={() => props.onOpenComposer("Question")}><span className={styles.blue}>{Icon.ask}</span>Ask</button>
              <input
                ref={fileRef}
                type="file"
                hidden
                multiple
                accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv"
                onChange={(e) => {
                  if (!props.composerOpen) props.onOpenComposer();
                  props.onAddFiles(e.target.files);
                  e.currentTarget.value = "";
                }}
              />
              {props.composerOpen && (
                <span className={styles.composerSubmit}>
                  <button type="button" className={styles.ghost} onClick={props.onCancelPost}>Cancel</button>
                  <button type="button" className={styles.postButton} onClick={props.onCreatePost} disabled={!props.postDraft.trim() && !props.attachments.length}>Post</button>
                </span>
              )}
            </div>
          </section>

          {/* Filters */}
          <div className={styles.filters} role="tablist" aria-label="Filter the feed">
            {FILTERS.map((f) => (
              <button key={f.key} type="button" role="tab" aria-selected={filter === f.key} onClick={() => setFilter(f.key)}>
                {f.key === "saved" && <span className={styles.filterIcon}>{Icon.bookmark}</span>}
                {f.label}
              </button>
            ))}
          </div>

          {visible.length === 0 && (
            <div className={`${styles.card} ${styles.empty}`}>
              {filter === "saved" ? (
                <>
                  <span>{Icon.bookmark}</span>
                  <strong>Nothing saved yet</strong>
                  <p>Tap the bookmark on any post to keep it here.</p>
                </>
              ) : (
                <>
                  <strong>No posts here yet</strong>
                  <p>Be the first to share one.</p>
                  <button type="button" className={styles.postButton} onClick={() => props.onOpenComposer(filter === "all" ? undefined : filter)}>Create a post</button>
                </>
              )}
            </div>
          )}

          {visible.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              reactions={reactions.filter((r) => r.postId === post.id)}
              comments={comments.filter((c) => c.postId === post.id).sort((a, b) => a.createdAt - b.createdAt)}
              event={post.eventId ? props.events.find((e) => e.id === post.eventId && e.status !== "canceled") : undefined}
              rsvpLabel={post.eventId ? props.myRsvpFor(post.eventId) : null}
              onViewEvents={props.onViewEvents}
              currentMemberId={currentMemberId}
              currentName={props.currentName}
              threadOpen={props.openComments.includes(post.id)}
              draft={props.commentDrafts[post.id] ?? ""}
              saved={saved.has(post.id)}
              onReact={(type) => props.onReact(post.id, type)}
              onToggleThread={() => props.onToggleCommentThread(post.id)}
              onDraft={(v) => props.onCommentDraft(post.id, v)}
              onComment={() => props.onAddComment(post.id)}
              onSave={() => {
                toggleSaved(post.id);
                setToast(saved.has(post.id) ? "Removed from saved" : "Saved");
              }}
              onShare={() => void share(post)}
            />
          ))}
        </div>

        {/* Right rail (wide screens) */}
        <aside className={styles.rail} aria-label="Your SBRA">
          {nextEvent && (
            <section className={styles.card + " " + styles.railCard}>
              <p className={styles.railLabel}>Next event</p>
              <div className={styles.eventRow}>
                <span className={styles.dateTile}>
                  <small>{new Date(nextEvent.startsAt).toLocaleDateString("en-US", { month: "short" })}</small>
                  <b>{new Date(nextEvent.startsAt).getDate()}</b>
                </span>
                <div>
                  <strong>{nextEvent.title}</strong>
                  <p>
                    {new Date(nextEvent.startsAt).toLocaleString("en-US", { weekday: "short", hour: "numeric", minute: "2-digit" })}
                    {nextEvent.venueName ? ` · ${nextEvent.venueName}` : ""}
                  </p>
                </div>
              </div>
              <button type="button" className={styles.railButton} onClick={props.onViewEvents}>
                {props.myRsvpFor(nextEvent.id) ? `You're ${props.myRsvpFor(nextEvent.id)} · View` : "RSVP"}
              </button>
            </section>
          )}
          <section className={styles.card + " " + styles.railCard}>
            <p className={styles.railLabel}>Your referrals</p>
            <strong className={styles.railBig}>{pending ? `${pending} awaiting your update` : "You're all caught up"}</strong>
            <button type="button" className={styles.railLink} onClick={props.onViewReferrals}>View referrals {Icon.chevron}</button>
          </section>
          {membersToMeet.length > 0 && (
            <section className={styles.card + " " + styles.railCard}>
              <p className={styles.railLabel}>Members to meet</p>
              <ul className={styles.meet}>
                {membersToMeet.map((b) => (
                  <li key={b.id}>
                    <span className={styles.avatarSm}>{initials(b.name)}</span>
                    <span>
                      <strong>{b.name}</strong>
                      <small>{b.category}</small>
                    </span>
                    <button type="button" onClick={() => props.onOpenBusiness(b)} aria-label={`View ${b.name}`}>View</button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {story !== null && stories[story] && (
        <StoryViewer
          stories={stories}
          index={story}
          onIndex={goToStory}
          onSeen={seeStory}
          onClose={closeStory}
          onRsvp={() => {
            setStory(null);
            props.onViewEvents();
          }}
        />
      )}

      {toast && <div className={styles.toast} role="status">{toast}</div>}
    </div>
  );
}

function QuickAction({ icon, label, hint, onClick }: { icon: ReactNode; label: string; hint: string; onClick: () => void }) {
  return (
    <button type="button" className={styles.quickAction} onClick={onClick} title={hint}>
      <span className={styles.quickIcon}>{icon}</span>
      {label}
    </button>
  );
}

/* --------------------------------------------------------------- a post */

function PostCard({
  post,
  event,
  rsvpLabel,
  onViewEvents,
  reactions,
  comments,
  currentMemberId,
  currentName,
  threadOpen,
  draft,
  saved,
  onReact,
  onToggleThread,
  onDraft,
  onComment,
  onSave,
  onShare
}: {
  post: CommunityPost;
  event?: CommunityEvent;
  rsvpLabel: string | null;
  onViewEvents: () => void;
  reactions: Reaction[];
  comments: Comment[];
  currentMemberId: string;
  currentName: string;
  threadOpen: boolean;
  draft: string;
  saved: boolean;
  onReact: (type: ReactionType) => void;
  onToggleThread: () => void;
  onDraft: (value: string) => void;
  onComment: () => void;
  onSave: () => void;
  onShare: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const [picker, setPicker] = useState(false);
  const [burst, setBurst] = useState(0);
  const [slide, setSlide] = useState(0);
  const [menu, setMenu] = useState(false);
  const pressTimer = useRef<number | undefined>(undefined);
  const hideTimer = useRef<number | undefined>(undefined);
  const lastTap = useRef(0);
  const commentRef = useRef<HTMLInputElement>(null);

  const mine = reactions.find((r) => r.memberId === currentMemberId);
  const total = post.reactions + reactions.length;
  const typesShown = useMemo(() => {
    const counts = new Map<ReactionType, number>([["celebrate", post.reactions]]);
    for (const r of reactions) counts.set(r.type, (counts.get(r.type) ?? 0) + 1);
    return [...counts.entries()].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([t]) => t).slice(0, 3);
  }, [reactions, post.reactions]);

  const pics = images(post);
  const files = (post.attachments ?? []).filter((a) => !(a.kind === "image" && a.url));
  const long = post.body.length > 240;
  const preview = threadOpen ? comments : comments.slice(-2);

  const react = (type: ReactionType) => {
    setPicker(false);
    onReact(type);
  };

  const onMediaTap = () => {
    const now = Date.now();
    if (now - lastTap.current < 320) {
      setBurst((b) => b + 1);
      if (!mine) onReact("celebrate");
      lastTap.current = 0;
    } else lastTap.current = now;
  };

  const showPicker = () => {
    window.clearTimeout(hideTimer.current);
    pressTimer.current = window.setTimeout(() => setPicker(true), 380);
  };
  const hidePicker = () => {
    window.clearTimeout(pressTimer.current);
    hideTimer.current = window.setTimeout(() => setPicker(false), 260);
  };

  const othersLabel = mine ? (total > 1 ? `You and ${(total - 1).toLocaleString()} others` : "You") : total.toLocaleString();

  return (
    <article className={`${styles.card} ${styles.post}`} aria-label={`Post by ${post.author}`}>
      <header className={styles.postHead}>
        {post.official ? (
          <span className={`${styles.avatar} ${styles.official}`}><SbraMark /></span>
        ) : (
          <span className={`${styles.avatar} ${pics.length ? styles.avatarRing : ""} ${toneClass(post.tone)}`}>{initials(post.author)}</span>
        )}
        <div className={styles.postWho}>
          <strong>
            {post.author}
            <span className={`${styles.verified} ${post.official ? styles.verifiedOfficial : ""}`} aria-label={post.official ? "Official SBRA account" : "SBRA member"}>
              <svg viewBox="0 0 24 24"><path d="m12 2 2.4 1.8 3-.2.9 2.9 2.5 1.7-1 2.8 1 2.8-2.5 1.7-.9 2.9-3-.2L12 22l-2.4-1.8-3 .2-.9-2.9-2.5-1.7 1-2.8-1-2.8 2.5-1.7.9-2.9 3 .2z" fill="currentColor" /><path d="m8.5 12.2 2.3 2.3 4.7-4.8" fill="none" stroke="#0b0c0e" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
            </span>
          </strong>
          <small>
            {post.businessName} · {post.timeAgo}
          </small>
        </div>
        <span className={`${styles.badge} ${post.pinned ? styles.badgePinned : ""}`}>{post.pinned ? "Pinned" : post.category}</span>
        <span className={styles.menuWrap}>
          <button type="button" className={styles.iconButton} aria-label={`More options for ${post.author}'s post`} aria-expanded={menu} onClick={() => setMenu((m) => !m)}>
            {Icon.more}
          </button>
          {menu && (
            <span className={styles.menu} role="menu" onMouseLeave={() => setMenu(false)}>
              <button type="button" role="menuitem" onClick={() => { setMenu(false); onSave(); }}>{Icon.bookmark}{saved ? "Remove from saved" : "Save post"}</button>
              <button type="button" role="menuitem" onClick={() => { setMenu(false); onShare(); }}>{Icon.share}Copy link</button>
            </span>
          )}
        </span>
      </header>

      {post.note && (
        <p className={styles.note}>
          {Icon.info}
          {post.note}
        </p>
      )}

      <div className={styles.body}>
        <p className={expanded || !long ? "" : styles.clamp}>{post.body}</p>
        {long && (
          <button type="button" className={styles.more} onClick={() => setExpanded((e) => !e)}>
            {expanded ? "See less" : "See more"}
          </button>
        )}
      </div>

      {event && (
        <div className={styles.eventCard}>
          <span className={styles.dateTile}>
            <small>{new Date(event.startsAt).toLocaleDateString("en-US", { month: "short" })}</small>
            <b>{new Date(event.startsAt).getDate()}</b>
          </span>
          <div>
            <strong>{event.title}</strong>
            <p>
              {new Date(event.startsAt).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
              {event.venueName ? ` · ${event.venueName}` : ""}
            </p>
          </div>
          <button type="button" className={rsvpLabel ? styles.ghost : styles.postButton} onClick={onViewEvents}>
            {rsvpLabel ? `You're ${rsvpLabel}` : "RSVP"}
          </button>
        </div>
      )}

      {pics.length > 0 && (
        <div className={styles.media} onClick={onMediaTap}>
          <div
            className={styles.track}
            onScroll={(e) => {
              const el = e.currentTarget;
              setSlide(Math.round(el.scrollLeft / el.clientWidth));
            }}
          >
            {pics.map((p) => (
              // eslint-disable-next-line @next/next/no-img-element
              <img key={p.id} src={p.url} alt={p.name} draggable={false} loading="lazy" />
            ))}
          </div>
          {pics.length > 1 && (
            <>
              <span className={styles.count}>{slide + 1}/{pics.length}</span>
              <span className={styles.slideDots}>{pics.map((p, i) => <i key={p.id} data-on={i === slide || undefined} />)}</span>
            </>
          )}
          {burst > 0 && (
            <span key={burst} className={styles.burst} aria-hidden>
              <svg viewBox="0 0 24 24"><path d="M12 20s-7.5-4.4-7.5-10A4.3 4.3 0 0 1 12 7.4 4.3 4.3 0 0 1 19.5 10c0 5.6-7.5 10-7.5 10z" /></svg>
            </span>
          )}
        </div>
      )}

      {files.length > 0 && (
        <div className={styles.files}>
          {files.map((f) => (
            <span key={f.id} className={styles.file}>{Icon.paperclip}{f.label ?? f.name}</span>
          ))}
        </div>
      )}

      {(total > 0 || comments.length > 0) && (
        <div className={styles.summary}>
          {total > 0 && (
            <span className={styles.summaryReacts}>
              <span className={styles.stack}>{typesShown.map((t) => <i key={t}>{reactionOf(t).emoji}</i>)}</span>
              {othersLabel}
            </span>
          )}
          {comments.length > 0 && (
            <button type="button" onClick={onToggleThread}>
              {comments.length} {comments.length === 1 ? "comment" : "comments"}
            </button>
          )}
        </div>
      )}

      <div className={styles.actions}>
        <span className={styles.reactWrap} onMouseEnter={showPicker} onMouseLeave={hidePicker}>
          {picker && (
            <span className={styles.picker} role="menu" aria-label="Choose a reaction">
              {REACTIONS.map((r) => (
                <button key={r.type} type="button" role="menuitem" aria-label={r.label} title={r.label} data-on={mine?.type === r.type || undefined} onClick={() => react(r.type)}>
                  {r.emoji}
                </button>
              ))}
            </span>
          )}
          <button
            type="button"
            className={styles.action}
            data-on={mine ? mine.type : undefined}
            aria-label={mine ? `Remove your ${reactionOf(mine.type).label.toLowerCase()} reaction` : "Celebrate post"}
            aria-pressed={Boolean(mine)}
            onClick={() => react(mine?.type ?? "celebrate")}
            onTouchStart={showPicker}
            onTouchEnd={() => window.clearTimeout(pressTimer.current)}
            onContextMenu={(e) => e.preventDefault()}
          >
            {mine && mine.type !== "celebrate" ? <span className={styles.emoji}>{reactionOf(mine.type).emoji}</span> : Icon.heart}
            <span>{mine ? reactionOf(mine.type).label : "Celebrate"}</span>
          </button>
        </span>
        <button
          type="button"
          className={styles.action}
          aria-label="Comment on post"
          onClick={() => {
            if (!threadOpen) onToggleThread();
            window.setTimeout(() => commentRef.current?.focus(), 30);
          }}
        >
          {Icon.comment}
          <span>Comment</span>
        </button>
        <button type="button" className={styles.action} aria-label="Share post" onClick={onShare}>
          {Icon.share}
          <span>Share</span>
        </button>
        <button type="button" className={`${styles.action} ${styles.save}`} aria-label={saved ? "Remove from saved" : "Save post"} aria-pressed={saved} data-on={saved || undefined} onClick={onSave}>
          {Icon.bookmark}
        </button>
      </div>

      {(preview.length > 0 || threadOpen) && (
        <div className={styles.comments}>
          {!threadOpen && comments.length > 2 && (
            <button type="button" className={styles.viewAll} onClick={onToggleThread}>
              View all {comments.length} comments
            </button>
          )}
          {preview.map((c) => (
            <div key={c.id} className={styles.comment}>
              <span className={styles.avatarXs}>{initials(c.authorName)}</span>
              <div className={styles.bubble}>
                <strong>{c.authorName}</strong>
                <p>{c.body}</p>
              </div>
            </div>
          ))}
        </div>
      )}

      <form
        className={styles.reply}
        onSubmit={(e) => {
          e.preventDefault();
          onComment();
        }}
      >
        <span className={styles.avatarXs}>{initials(currentName || "SB")}</span>
        <input ref={commentRef} aria-label="Add a comment" placeholder="Add a comment…" value={draft} onChange={(e) => onDraft(e.target.value)} />
        {draft.trim() && <button type="submit">Post</button>}
      </form>
    </article>
  );
}

/* ------------------------------------------------------------- stories */

type Story =
  | { id: string; kind: "event"; name: string; event: CommunityEvent }
  | { id: string; kind: "post"; name: string; post: CommunityPost; photo: PostAttachment };

const STORY_MS = 5000;

function StoryViewer({
  stories,
  index,
  onIndex,
  onSeen,
  onClose,
  onRsvp
}: {
  stories: Story[];
  index: number;
  onIndex: (i: number) => void;
  onSeen: (id: string) => void;
  onClose: () => void;
  onRsvp: () => void;
}) {
  const story = stories[index];
  const [paused, setPaused] = useState(false);

  useEffect(() => onSeen(story.id), [story.id, onSeen]);

  useEffect(() => {
    if (paused) return;
    const t = window.setTimeout(() => onIndex(index + 1), STORY_MS);
    return () => window.clearTimeout(t);
  }, [index, paused, onIndex]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") onIndex(index + 1);
      if (e.key === "ArrowLeft") onIndex(Math.max(0, index - 1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [index, onClose, onIndex]);

  return (
    <div className={styles.storyLayer} role="dialog" aria-modal="true" aria-label="Stories">
      <button type="button" className={styles.storyScrim} aria-label="Close stories" onClick={onClose} />
      <div className={styles.storyFrame} data-paused={paused || undefined} onPointerDown={() => setPaused(true)} onPointerUp={() => setPaused(false)} onPointerLeave={() => setPaused(false)}>
        <div className={styles.storyBars}>
          {stories.map((s, i) => (
            <span key={s.id}>{i < index ? <i data-full /> : i === index ? <i key={index} className={styles.storyFill} /> : null}</span>
          ))}
        </div>
        <header className={styles.storyHead}>
          {story.kind === "event" || story.post.official ? (
            <span className={`${styles.avatarSm} ${styles.official}`}><SbraMark /></span>
          ) : (
            <span className={styles.avatarSm}>{initials(story.post.author)}</span>
          )}
          <span>
            <strong>{story.kind === "event" ? "SBRA" : story.post.author}</strong>
            <small>{story.kind === "event" ? "Upcoming event" : `${story.post.businessName} · ${story.post.timeAgo}`}</small>
          </span>
          <button type="button" onClick={onClose} aria-label="Close stories">{Icon.close}</button>
        </header>

        {story.kind === "post" ? (
          <>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img key={story.id} className={styles.storyImage} src={story.photo.url} alt={story.photo.name} />
            <div className={styles.storyCaption}>
              <p>{story.post.body}</p>
              {story.post.note && <small>{story.post.note}</small>}
            </div>
          </>
        ) : (
          <div key={story.id} className={styles.storyEventCard}>
            <span className={styles.dateTileLg}>
              <small>{new Date(story.event.startsAt).toLocaleDateString("en-US", { month: "short" })}</small>
              <b>{new Date(story.event.startsAt).getDate()}</b>
            </span>
            <h3>{story.event.title}</h3>
            <p>{new Date(story.event.startsAt).toLocaleString("en-US", { weekday: "long", hour: "numeric", minute: "2-digit" })}</p>
            {story.event.venueName && <p>{story.event.venueName}</p>}
            <button type="button" className={styles.postButton} onClick={onRsvp}>RSVP</button>
          </div>
        )}

        <button type="button" className={styles.storyPrev} aria-label="Previous story" onClick={() => onIndex(Math.max(0, index - 1))} />
        <button type="button" className={styles.storyNext} aria-label="Next story" onClick={() => onIndex(index + 1)} />
      </div>
    </div>
  );
}
