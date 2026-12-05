"use client";

import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import type { GaryEvent } from "@/app/api/gary/route";
import type { GaryAction, GaryToolResult } from "@/lib/gary/tools";
import { SbraMark } from "../launch/sbra-mark";
import { checkSignedIn } from "./access";
import { dispatchGaryAction } from "./actions";
import { chooseRef, clickRef, fillRef, readScreen } from "./screen";
import { emptyStore, loadStore, needsRecap, saveStore, transcriptOf, type Entry, type GaryStore } from "./store";
import styles from "./ask-gary.module.css";

type Message = Anthropic.Beta.BetaMessageParam;
type AppContext = {
  signedIn?: boolean;
  member?: { name: string } | null;
  referrals?: { receivedAwaitingUpdate: number } | null;
  upcomingEvents?: Array<{ title: string; myRsvp: string | null }>;
  [key: string]: unknown;
};

const sleep = (ms: number) => new Promise((r) => window.setTimeout(r, ms));

const chipFor: Record<string, (input: Record<string, unknown>) => string | null> = {
  navigate: (i) => `Opened ${String(i.view)}`,
  open_business: () => "Opened a business profile",
  start_referral: () => "Opened a referral draft",
  draft_post: () => "Drafted a post",
  rsvp_event: (i) => `RSVP set to ${String(i.status)}`,
  open_tool: () => "Opened a business tool",
  remember: (i) => `Remembered: ${String(i.note)}`,
  forget: () => "Forgot an old note",
  click: () => null,
  fill: () => null,
  choose: () => null,
  read_screen: () => null,
  search_directory: () => null
};

/** Minimal, safe formatting for Gary's replies: paragraphs, bullets, **bold** and links. */
function renderReply(text: string): ReactNode {
  const inline = (line: string, key: string) =>
    line.split(/(\*\*[^*]+\*\*|https?:\/\/[^\s)]+)/g).map((part, i) => {
      if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={`${key}-${i}`}>{part.slice(2, -2)}</strong>;
      if (/^https?:\/\//.test(part)) return <a key={`${key}-${i}`} href={part} target="_blank" rel="noreferrer">{part.replace(/^https?:\/\/(www\.)?/, "").slice(0, 48)}</a>;
      return <Fragment key={`${key}-${i}`}>{part}</Fragment>;
    });
  return text.split(/\n{2,}/).map((block, b) => {
    const lines = block.split("\n").filter((l) => l.trim());
    if (lines.length && lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
      return <ul key={b}>{lines.map((l, i) => <li key={i}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""), `${b}-${i}`)}</li>)}</ul>;
    }
    return <p key={b}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, `${b}-${i}`)}</Fragment>)}</p>;
  });
}

/** The app's context when it's open; on the home wheel the app isn't mounted, so there's only the screen. */
function readAppContext(): AppContext {
  try {
    return JSON.parse(dispatchGaryAction("__context", {}) ?? "") as AppContext;
  } catch {
    return { signedIn: true, screen: "home (category wheel)" };
  }
}

const LAST_KEY = "sbra.gary.v1.__member";

/** Which member's memory to use. On the home wheel the member isn't known, so reuse the last one. */
function keyFor(context: AppContext) {
  const name = context.member?.name?.toLowerCase().replace(/[^a-z0-9]+/g, "-");
  try {
    if (name) window.localStorage.setItem(LAST_KEY, name);
    return name || window.localStorage.getItem(LAST_KEY) || "member";
  } catch {
    return name || "member";
  }
}

function suggestionsFor(context: AppContext, store: GaryStore): string[] {
  const list: string[] = [];
  if (store.memories.length || store.recaps.length) list.push("Let's pick up where we left off");
  if (context.referrals?.receivedAwaitingUpdate) list.push("Help me update the referral that's waiting on me");
  const next = context.upcomingEvents?.find((e) => !e.myRsvp);
  if (next) list.push(`RSVP me to ${next.title}`);
  list.push("What should I focus on this week?", "How do I get more referrals?", "Find me a bookkeeper");
  return list.slice(0, 4);
}

export function AskGary({
  open,
  onClose,
  onEnterApp,
  onGoHome
}: {
  open: boolean;
  onClose: () => void;
  /** Opens the app at a section when Gary navigates from the home wheel. */
  onEnterApp: (view: string) => void;
  onGoHome: () => void;
}) {
  const [store, setStore] = useState<GaryStore>(emptyStore);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [working, setWorking] = useState(false);
  const [showMemory, setShowMemory] = useState(false);
  const [suggestions, setSuggestions] = useState<string[]>([]);
  /** null while checking; Gary only talks to signed-in members. */
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const storeRef = useRef(store);
  const keyRef = useRef<string | null>(null);
  const streamingRef = useRef(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  const update = useCallback((fn: (s: GaryStore) => GaryStore) => {
    storeRef.current = fn(storeRef.current);
    setStore(storeRef.current);
    if (keyRef.current) saveStore(keyRef.current, storeRef.current);
  }, []);

  /** Load the signed-in member's conversation and memory. */
  const syncMember = useCallback(() => {
    const context = readAppContext();
    const next = keyFor(context);
    if (next !== keyRef.current) {
      const loaded = loadStore(next);
      keyRef.current = next;
      storeRef.current = loaded;
      setStore(loaded);
    }
    return context;
  }, []);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    setSignedIn(null);
    void checkSignedIn().then((ok) => {
      if (cancelled) return;
      setSignedIn(ok);
      if (!ok) return;
      setSuggestions(suggestionsFor(syncMember(), storeRef.current));
      window.setTimeout(() => inputRef.current?.focus(), 60);
    });
    return () => {
      cancelled = true;
    };
  }, [open, syncMember]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [store.entries, busy]);

  useEffect(() => {
    if (!open) return;
    // Capture phase so Escape closes only Gary, not a dialog Gary opened underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      if (showMemory) setShowMemory(false);
      else onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose, showMemory]);

  const addEntry = (entry: Entry) => {
    streamingRef.current = false;
    update((s) => ({ ...s, entries: [...s.entries, entry] }));
  };

  const appendText = (text: string) =>
    update((s) => {
      const entries = [...s.entries];
      const last = entries[entries.length - 1];
      if (streamingRef.current && last?.kind === "gary") entries[entries.length - 1] = { kind: "gary", text: last.text + text };
      else entries.push({ kind: "gary", text: text.replace(/^\s+/, "") });
      streamingRef.current = true;
      return { ...s, entries };
    });

  function contextBlock() {
    const app = syncMember();
    const s = storeRef.current;
    return JSON.stringify({
      today: new Date().toLocaleString("en-US", { weekday: "long", month: "long", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit" }),
      ...app,
      memories: s.memories.map((m) => ({ id: m.id, note: m.note })),
      earlierConversations: s.recaps.slice(-5).map((r) => ({ ended: new Date(r.endedAt).toLocaleDateString("en-US"), recap: r.summary }))
    });
  }

  async function runAction(action: GaryAction): Promise<string> {
    const { name, input } = action;
    switch (name) {
      case "remember": {
        const note = String(input.note ?? "").trim();
        if (!note) return "Nothing to save.";
        const id = `m${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`;
        update((s) => ({ ...s, memories: [...s.memories, { id, note, savedAt: Date.now() }] }));
        return `Saved as ${id}.`;
      }
      case "forget": {
        const exists = storeRef.current.memories.some((m) => m.id === input.memory_id);
        update((s) => ({ ...s, memories: s.memories.filter((m) => m.id !== input.memory_id) }));
        return exists ? "Forgotten." : "No note with that id.";
      }
      case "read_screen":
        return readScreen();
      case "click": {
        const result = clickRef(input.ref, input.confirmed);
        await sleep(450);
        return result;
      }
      case "fill": {
        const result = fillRef(input.ref, input.text);
        await sleep(120);
        return result;
      }
      case "choose": {
        const result = chooseRef(input.ref, input.option);
        await sleep(200);
        return result;
      }
      case "navigate":
        if (input.view === "home") {
          onGoHome();
          await sleep(400);
          return "Showing the home screen (the category wheel).";
        }
        break;
    }
    const result = dispatchGaryAction(name, input);
    if (name === "navigate" && result === undefined) {
      onEnterApp(String(input.view));
      await sleep(600);
      return `Opened the ${String(input.view)} section. If the member isn't signed in, the sign-in screen shows first.`;
    }
    await sleep(350);
    return result ?? "The app isn't open yet. Navigate to a section first, then try again.";
  }

  /** POSTs one leg of the conversation and streams Gary's reply into the panel. */
  async function streamTurn(body: { messages: Message[]; toolResults?: GaryToolResult[] }): Promise<GaryEvent> {
    let response: Response;
    try {
      response = await fetch("/api/gary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    } catch {
      return { type: "error", error: "Couldn't reach Gary. Check your connection and try again." };
    }
    if (response.status === 401) {
      setSignedIn(false);
      return { type: "error", error: "Sign in to talk to Gary." };
    }
    if (!response.body || !response.headers.get("content-type")?.includes("ndjson")) {
      try {
        return (await response.json()) as GaryEvent;
      } catch {
        return { type: "error", error: "Couldn't reach Gary. Try again." };
      }
    }
    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let final: GaryEvent = { type: "error", error: "Gary's reply was cut off. Try again." };
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let newline;
      while ((newline = buffer.indexOf("\n")) >= 0) {
        const line = buffer.slice(0, newline).trim();
        buffer = buffer.slice(newline + 1);
        if (!line) continue;
        const event = JSON.parse(line) as GaryEvent;
        if (event.type === "text") appendText(event.text);
        else if (event.type === "tool") {
          if (event.name === "search_gary_library") addEntry({ kind: "action", text: "Looking through Gary's library" });
          else streamingRef.current = false;
        } else final = event;
      }
    }
    return final;
  }

  async function recapIfLong() {
    const s = storeRef.current;
    if (!needsRecap(s.history)) return;
    let summary = "";
    try {
      const response = await fetch("/api/gary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "recap", transcript: transcriptOf(s.history) }) });
      summary = ((await response.json()) as { recap?: string }).recap ?? "";
    } catch {
      /* fall through: start fresh without a recap rather than fail the message */
    }
    update((st) => ({
      ...st,
      history: [],
      recaps: summary ? [...st.recaps, { summary, endedAt: Date.now() }] : st.recaps,
      entries: [...st.entries, { kind: "divider", text: "Earlier conversation saved to Gary's memory" }]
    }));
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setDraft("");
    setShowMemory(false);
    setBusy(true);
    await recapIfLong();
    addEntry({ kind: "user", text: question });
    const userMessage: Message = {
      role: "user",
      content: [
        { type: "text", text: `<app_context>${contextBlock()}</app_context>` },
        { type: "text", text: question }
      ]
    };
    let event = await streamTurn({ messages: [...storeRef.current.history, userMessage] });
    for (let guard = 0; event.type === "actions" && guard < 25; guard++) {
      setWorking(true);
      const toolResults: GaryToolResult[] = [...event.resolved];
      for (const action of event.pending) {
        let content: string;
        try {
          content = await runAction(action);
        } catch (error) {
          content = `That didn't work: ${String(error)}`;
        }
        toolResults.push({ tool_use_id: action.id, content });
        const chip = action.name === "click" && content.startsWith("Clicked") ? content.replace(/\.$/, "") : chipFor[action.name]?.(action.input);
        if (chip) addEntry({ kind: "action", text: chip });
        else streamingRef.current = false;
      }
      event = await streamTurn({ messages: event.messages, toolResults });
    }
    setWorking(false);
    if (event.type === "done") update((s) => ({ ...s, history: event.messages }));
    else if (event.type === "error") addEntry({ kind: "error", text: event.error });
    else addEntry({ kind: "error", text: "That took more steps than I can manage at once. Tell me where I got to and I'll keep going." });
    streamingRef.current = false;
    setBusy(false);
  }

  async function startFresh() {
    if (busy) return;
    setBusy(true);
    if (storeRef.current.history.length) {
      // Force a recap of whatever has been said, then clear the live thread.
      storeRef.current = { ...storeRef.current };
      const s = storeRef.current;
      let summary = "";
      try {
        const response = await fetch("/api/gary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ mode: "recap", transcript: transcriptOf(s.history) }) });
        summary = ((await response.json()) as { recap?: string }).recap ?? "";
      } catch {
        /* keep going without a recap */
      }
      update((st) => ({ ...st, history: [], entries: [], recaps: summary ? [...st.recaps, { summary, endedAt: Date.now() }] : st.recaps }));
    } else {
      update((st) => ({ ...st, entries: [] }));
    }
    setShowMemory(false);
    setSuggestions(suggestionsFor(readAppContext(), storeRef.current));
    setBusy(false);
  }

  function forgetEverything() {
    if (!window.confirm("Clear everything Gary remembers about you, including this conversation?")) return;
    update(() => emptyStore());
    setShowMemory(false);
    setSuggestions(suggestionsFor(readAppContext(), storeRef.current));
  }

  const entries = store.entries;

  return (
    <div className={styles.layer} data-open={open || undefined} data-working={working || undefined} aria-hidden={!open} data-gary-ui>
      <button type="button" className={styles.scrim} tabIndex={-1} aria-label="Close Ask Gary" onClick={onClose} />
      <aside className={styles.panel} role="dialog" aria-modal="true" aria-label="Ask Gary">
        <header className={styles.header}>
          <span className={styles.avatar} data-busy={busy || undefined}><SbraMark /></span>
          <div>
            <h2>Ask Gary</h2>
            <p>{working ? "Working in the app…" : busy ? "Thinking…" : "Gary Seibert · your SBRA guide"}</p>
          </div>
          {signedIn && (
            <button type="button" className={styles.headerButton} onClick={() => setShowMemory((v) => !v)} aria-pressed={showMemory}>
              Memory{store.memories.length ? ` · ${store.memories.length}` : ""}
            </button>
          )}
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">×</button>
        </header>

        {signedIn !== true ? (
          <div className={styles.thread}>
            {signedIn === false && (
              <div className={styles.welcome}>
                <SbraMark className={styles.welcomeMark} />
                <h3>Sign in to talk to Gary</h3>
                <p>Ask Gary is for SBRA members. Sign in and he'll pick up right where you left off, with your referrals, events and goals in mind.</p>
                <div className={styles.suggestions}>
                  <button
                    type="button"
                    className={styles.signIn}
                    onClick={() => {
                      onClose();
                      onEnterApp("home");
                    }}
                  >
                    Sign in
                  </button>
                </div>
              </div>
            )}
          </div>
        ) : showMemory ? (
          <div className={styles.memory}>
            <h3>What Gary remembers about you</h3>
            <p>Gary saves notes as you talk so he can pick up where you left off. Remove anything you'd rather he forget.</p>
            {store.memories.length ? (
              <ul>
                {store.memories.map((m) => (
                  <li key={m.id}>
                    <span>{m.note}</span>
                    <button type="button" aria-label={`Forget: ${m.note}`} onClick={() => update((s) => ({ ...s, memories: s.memories.filter((x) => x.id !== m.id) }))}>×</button>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={styles.memoryEmpty}>Nothing yet. Tell Gary about your business and goals and he'll remember.</p>
            )}
            {store.recaps.length > 0 && <p className={styles.memoryMeta}>Plus recaps of {store.recaps.length} earlier conversation{store.recaps.length === 1 ? "" : "s"}.</p>}
            <div className={styles.memoryActions}>
              <button type="button" onClick={() => void startFresh()} disabled={busy || (!store.history.length && !entries.length)}>Start a fresh conversation</button>
              <button type="button" className={styles.danger} onClick={forgetEverything}>Forget everything</button>
            </div>
          </div>
        ) : (
          <div ref={scrollRef} className={styles.thread} aria-live="polite">
            {entries.length === 0 ? (
              <div className={styles.welcome}>
                <SbraMark className={styles.welcomeMark} />
                <h3>{store.memories.length || store.recaps.length ? "Good to see you again." : "What can I help you with?"}</h3>
                <p>Talk to me like you would over coffee. I'll remember what matters, and I can take care of things in the app for you.</p>
                <div className={styles.suggestions}>
                  {suggestions.map((s) => (
                    <button key={s} type="button" onClick={() => void send(s)}>{s}</button>
                  ))}
                </div>
              </div>
            ) : (
              entries.map((entry, i) => (
                <div key={i} className={styles[entry.kind]} data-selectable={entry.kind === "gary" || undefined}>
                  {entry.kind === "gary" ? renderReply(entry.text) : entry.kind === "action" ? <><span aria-hidden>✓</span> {entry.text}</> : entry.text}
                </div>
              ))
            )}
            {busy && !streamingRef.current && <div className={styles.typing} aria-label="Gary is thinking"><span /><span /><span /></div>}
          </div>
        )}

        {signedIn && <form
          className={styles.composer}
          onSubmit={(e) => {
            e.preventDefault();
            void send(draft);
          }}
        >
          <textarea
            ref={inputRef}
            rows={1}
            value={draft}
            placeholder={busy ? "Gary is replying…" : "Talk to Gary…"}
            aria-label="Message Ask Gary"
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send(draft);
              }
            }}
          />
          <button type="submit" disabled={busy || !draft.trim()} aria-label="Send">
            <svg viewBox="0 0 24 24" aria-hidden><path d="M4 12h14M13 6l6 6-6 6" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </form>}
      </aside>
    </div>
  );
}
