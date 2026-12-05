import type Anthropic from "@anthropic-ai/sdk";

/**
 * Ask Gary's memory, kept per member in this browser's localStorage:
 * - history: the live conversation sent to the model (append-only)
 * - entries: what the chat panel shows
 * - memories: lasting notes Gary saved with the remember tool
 * - recaps: summaries of earlier conversations, written when one grows long
 *
 * When the app moves to the live backend these belong in the database, keyed
 * by person, so Gary remembers the member on every device.
 */

export type Entry =
  | { kind: "user"; text: string }
  | { kind: "gary"; text: string }
  | { kind: "action"; text: string }
  | { kind: "error"; text: string }
  | { kind: "divider"; text: string };

export type Memory = { id: string; note: string; savedAt: number };
export type Recap = { summary: string; endedAt: number };

export type GaryStore = {
  history: Anthropic.Beta.BetaMessageParam[];
  entries: Entry[];
  memories: Memory[];
  recaps: Recap[];
};

const PREFIX = "sbra.gary.v1.";
const MAX_MEMORIES = 80;
const MAX_RECAPS = 12;
const MAX_ENTRIES = 300;

export const emptyStore = (): GaryStore => ({ history: [], entries: [], memories: [], recaps: [] });

export function loadStore(key: string): GaryStore {
  try {
    const raw = window.localStorage.getItem(PREFIX + key);
    if (!raw) return emptyStore();
    return { ...emptyStore(), ...(JSON.parse(raw) as Partial<GaryStore>) };
  } catch {
    return emptyStore();
  }
}

export function saveStore(key: string, store: GaryStore) {
  const trimmed: GaryStore = {
    history: store.history,
    entries: store.entries.slice(-MAX_ENTRIES),
    memories: store.memories.slice(-MAX_MEMORIES),
    recaps: store.recaps.slice(-MAX_RECAPS)
  };
  try {
    window.localStorage.setItem(PREFIX + key, JSON.stringify(trimmed));
  } catch {
    // Storage full: keep memories and recaps, drop the oldest half of the visible log.
    try {
      window.localStorage.setItem(PREFIX + key, JSON.stringify({ ...trimmed, entries: trimmed.entries.slice(-MAX_ENTRIES / 2) }));
    } catch {
      /* give up quietly; the conversation still works in memory */
    }
  }
}

export function clearStore(key: string) {
  window.localStorage.removeItem(PREFIX + key);
}

/** A conversation this big gets recapped and restarted before the next send. */
export function needsRecap(history: GaryStore["history"]) {
  return history.length > 140 || JSON.stringify(history).length > 500_000;
}

/** Plain-text transcript of the conversation for the recap request. */
export function transcriptOf(history: GaryStore["history"]) {
  const lines: string[] = [];
  for (const message of history) {
    const blocks = typeof message.content === "string" ? [{ type: "text", text: message.content }] : message.content;
    for (const block of blocks as Array<{ type: string; text?: string; name?: string; input?: unknown }>) {
      if (block.type === "text" && block.text && !block.text.startsWith("<app_context>")) {
        lines.push(`${message.role === "user" ? "Member" : "Gary"}: ${block.text}`);
      } else if (block.type === "tool_use" && block.name && !["read_screen", "search_gary_library", "search_directory"].includes(block.name)) {
        lines.push(`[Gary used ${block.name} ${JSON.stringify(block.input)}]`);
      }
    }
  }
  return lines.join("\n");
}
