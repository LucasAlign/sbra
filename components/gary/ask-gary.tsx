"use client";

import { Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import type Anthropic from "@anthropic-ai/sdk";
import type { GaryResponse } from "@/app/api/gary/route";
import type { GaryToolResult } from "@/lib/gary/tools";
import { SbraMark } from "../launch/sbra-mark";
import { dispatchGaryAction } from "./actions";
import styles from "./ask-gary.module.css";

type Message = Anthropic.Beta.BetaMessageParam;

type Entry =
  | { kind: "user"; text: string }
  | { kind: "gary"; text: string }
  | { kind: "action"; text: string }
  | { kind: "error"; text: string };

const suggestions = [
  "How do I get more referrals?",
  "Find me a bookkeeper",
  "What's coming up this week?",
  "Help me write my 30-second pitch"
];

const actionLabels: Record<string, (input: Record<string, unknown>) => string> = {
  navigate: (i) => `Opened ${String(i.view)}`,
  search_directory: (i) => `Searched the directory for “${String(i.query)}”`,
  open_business: () => "Opened a business profile",
  start_referral: () => "Opened a referral draft",
  draft_post: () => "Drafted a post for you",
  rsvp_event: (i) => `RSVP set to ${String(i.status)}`,
  open_tool: () => "Opened a business tool"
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
    const lines = block.split("\n");
    if (lines.every((l) => /^\s*([-*•]|\d+\.)\s+/.test(l))) {
      return <ul key={b}>{lines.map((l, i) => <li key={i}>{inline(l.replace(/^\s*([-*•]|\d+\.)\s+/, ""), `${b}-${i}`)}</li>)}</ul>;
    }
    return <p key={b}>{lines.map((l, i) => <Fragment key={i}>{i > 0 && <br />}{inline(l, `${b}-${i}`)}</Fragment>)}</p>;
  });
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
  const [history, setHistory] = useState<Message[]>([]);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (open) window.setTimeout(() => inputRef.current?.focus(), 60);
  }, [open]);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [entries, busy]);

  useEffect(() => {
    if (!open) return;
    // Capture phase so Escape closes only Gary, not a dialog Gary opened underneath.
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      e.stopPropagation();
      onClose();
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [open, onClose]);

  const appContext = () => dispatchGaryAction("__context", {}) ?? JSON.stringify({ signedIn: false, screen: "home (category wheel)" });

  const runAction = (name: string, input: Record<string, unknown>): string => {
    if (name === "navigate" && input.view === "home") {
      onGoHome();
      return "Showing the home screen.";
    }
    const result = dispatchGaryAction(name, input);
    if (result !== undefined) return result;
    if (name === "navigate") {
      onEnterApp(String(input.view));
      return `Opened the ${String(input.view)} section. If the member isn't signed in, the sign-in screen shows first.`;
    }
    return "The app isn't open yet. Navigate to a section first, then try this again.";
  };

  async function call(body: { messages: Message[]; toolResults?: GaryToolResult[] }): Promise<GaryResponse> {
    const response = await fetch("/api/gary", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    try {
      return (await response.json()) as GaryResponse;
    } catch {
      return { status: "error", error: "Couldn't reach Gary. Check your connection and try again." };
    }
  }

  async function send(text: string) {
    const question = text.trim();
    if (!question || busy) return;
    setDraft("");
    setEntries((list) => [...list, { kind: "user", text: question }]);
    setBusy(true);
    const userMessage: Message = {
      role: "user",
      content: [
        { type: "text", text: `<app_context>${appContext()}</app_context>` },
        { type: "text", text: question }
      ]
    };
    let result = await call({ messages: [...history, userMessage] });
    // Carry out any app actions Gary asks for, then hand the results back.
    for (let guard = 0; result.status === "actions" && guard < 8; guard++) {
      const toolResults: GaryToolResult[] = [...result.resolved];
      const done: Entry[] = [];
      for (const action of result.pending) {
        const content = runAction(action.name, action.input);
        toolResults.push({ tool_use_id: action.id, content });
        if (action.name !== "search_directory") done.push({ kind: "action", text: actionLabels[action.name]?.(action.input) ?? action.name });
      }
      if (done.length) setEntries((list) => [...list, ...done]);
      result = await call({ messages: result.messages, toolResults });
    }
    if (result.status === "reply") {
      setHistory(result.messages);
      setEntries((list) => [...list, { kind: "gary", text: result.reply }]);
    } else if (result.status === "error") {
      setEntries((list) => [...list, { kind: "error", text: result.error }]);
    } else {
      setHistory(result.messages);
      setEntries((list) => [...list, { kind: "error", text: "I lost my train of thought. Could you ask that again?" }]);
    }
    setBusy(false);
  }

  function reset() {
    setHistory([]);
    setEntries([]);
    setDraft("");
    inputRef.current?.focus();
  }

  return (
    <div className={styles.layer} data-open={open || undefined} aria-hidden={!open}>
      <button type="button" className={styles.scrim} tabIndex={-1} aria-label="Close Ask Gary" onClick={onClose} />
      <aside className={styles.panel} role="dialog" aria-modal="true" aria-label="Ask Gary">
        <header className={styles.header}>
          <span className={styles.avatar}><SbraMark /></span>
          <div>
            <h2>Ask Gary</h2>
            <p>Gary Seibert · your SBRA guide</p>
          </div>
          {entries.length > 0 && <button type="button" className={styles.headerButton} onClick={reset} disabled={busy}>New chat</button>}
          <button type="button" className={styles.close} onClick={onClose} aria-label="Close">×</button>
        </header>

        <div ref={scrollRef} className={styles.thread} aria-live="polite">
          {entries.length === 0 ? (
            <div className={styles.welcome}>
              <SbraMark className={styles.welcomeMark} />
              <h3>What can I help you with?</h3>
              <p>Ask me about growing your business, or tell me what you need and I'll take you there.</p>
              <div className={styles.suggestions}>
                {suggestions.map((s) => (
                  <button key={s} type="button" onClick={() => void send(s)}>{s}</button>
                ))}
              </div>
            </div>
          ) : (
            entries.map((entry, i) => (
              <div key={i} className={styles[entry.kind]}>
                {entry.kind === "gary" ? renderReply(entry.text) : entry.kind === "action" ? <><span aria-hidden>✓</span> {entry.text}</> : entry.text}
              </div>
            ))
          )}
          {busy && <div className={styles.typing} aria-label="Gary is thinking"><span /><span /><span /></div>}
        </div>

        <form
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
            placeholder="Ask Gary anything…"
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
        </form>
      </aside>
    </div>
  );
}
