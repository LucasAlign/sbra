import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { searchLibrary } from "@/lib/gary/knowledge";
import { GARY_SYSTEM_PROMPT } from "@/lib/gary/prompt";
import { SERVER_TOOLS, garyTools, type GaryAction, type GaryToolResult } from "@/lib/gary/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Message = Anthropic.Beta.BetaMessageParam;

type GaryRequest = { messages: Message[]; toolResults?: GaryToolResult[] };

export type GaryResponse =
  | { status: "reply"; messages: Message[]; reply: string }
  | { status: "actions"; messages: Message[]; pending: GaryAction[]; resolved: GaryToolResult[] }
  | { status: "error"; error: string };

const MODEL = "claude-opus-5-5";
const MAX_SERVER_ROUNDS = 6;
const MAX_MESSAGES = 80;
const MAX_BODY_BYTES = 600_000;

// Light per-IP throttle so an open endpoint can't run up the API bill.
const hits = new Map<string, number[]>();
function throttled(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 5 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 40;
}

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

function lastAssistantToolUses(messages: Message[]) {
  const last = messages[messages.length - 1];
  if (!last || last.role !== "assistant" || typeof last.content === "string") return [];
  return last.content.filter((b): b is Anthropic.Beta.BetaToolUseBlockParam => b.type === "tool_use");
}

async function runServerTool(name: string, input: unknown): Promise<string> {
  if (name === "search_gary_library") {
    const query = typeof (input as { query?: unknown })?.query === "string" ? (input as { query: string }).query : "";
    const hits = await searchLibrary(query);
    if (!hits.length) return "No matching material in Gary's library for that topic.";
    return JSON.stringify(hits);
  }
  throw new Error(`Unknown server tool ${name}`);
}

function textOf(content: Anthropic.Beta.BetaContentBlock[]) {
  return content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n\n")
    .trim();
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return NextResponse.json<GaryResponse>(
      { status: "error", error: "Ask Gary isn't connected yet. Add an ANTHROPIC_API_KEY to the app's environment to turn him on." },
      { status: 503 }
    );
  }

  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (throttled(ip)) {
    return NextResponse.json<GaryResponse>({ status: "error", error: "Let's slow down a little. Try again in a few minutes." }, { status: 429 });
  }

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) {
    return NextResponse.json<GaryResponse>({ status: "error", error: "This conversation has gotten long. Start a new chat to keep going." }, { status: 413 });
  }

  let body: GaryRequest;
  try {
    body = JSON.parse(raw) as GaryRequest;
  } catch {
    return NextResponse.json<GaryResponse>({ status: "error", error: "Bad request." }, { status: 400 });
  }
  const messages = Array.isArray(body.messages) ? [...body.messages] : [];
  if (!messages.length || messages.length > MAX_MESSAGES) {
    return NextResponse.json<GaryResponse>({ status: "error", error: "This conversation has gotten long. Start a new chat to keep going." }, { status: 400 });
  }

  // Results from the browser for the client tools of the last assistant turn:
  // return every tool_result in one user message, in tool_use order.
  if (body.toolResults?.length) {
    const byId = new Map(body.toolResults.map((r) => [r.tool_use_id, r]));
    const uses = lastAssistantToolUses(messages);
    messages.push({
      role: "user",
      content: uses.map((use) => {
        const result = byId.get(use.id);
        return {
          type: "tool_result" as const,
          tool_use_id: use.id,
          content: result?.content ?? "No result was returned for this action.",
          is_error: result ? result.is_error : true
        };
      })
    });
  }

  try {
    for (let round = 0; round < MAX_SERVER_ROUNDS; round++) {
      const response = await getClient().beta.messages.create({
        model: MODEL,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        thinking: { type: "adaptive" },
        output_config: { effort: "medium" },
        cache_control: { type: "ephemeral" },
        system: GARY_SYSTEM_PROMPT,
        tools: garyTools,
        messages
      });

      if (response.stop_reason === "refusal") {
        return NextResponse.json<GaryResponse>({
          status: "reply",
          messages,
          reply: "That's not something I can help with here. Ask me about growing your business or anything in the SBRA app."
        });
      }

      messages.push({ role: "assistant", content: response.content as Anthropic.Beta.BetaContentBlockParam[] });

      if (response.stop_reason !== "tool_use") {
        return NextResponse.json<GaryResponse>({ status: "reply", messages, reply: textOf(response.content) || "…" });
      }

      const uses = response.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === "tool_use");
      const resolved: GaryToolResult[] = [];
      for (const use of uses.filter((u) => SERVER_TOOLS.has(u.name))) {
        try {
          resolved.push({ tool_use_id: use.id, content: await runServerTool(use.name, use.input) });
        } catch (error) {
          resolved.push({ tool_use_id: use.id, content: String(error), is_error: true });
        }
      }
      const pending = uses
        .filter((u) => !SERVER_TOOLS.has(u.name))
        .map((u) => ({ id: u.id, name: u.name, input: (u.input ?? {}) as Record<string, unknown> }));

      if (pending.length) {
        return NextResponse.json<GaryResponse>({ status: "actions", messages, pending, resolved });
      }
      messages.push({
        role: "user",
        content: resolved.map((r) => ({ type: "tool_result" as const, tool_use_id: r.tool_use_id, content: r.content, is_error: r.is_error }))
      });
    }
    return NextResponse.json<GaryResponse>({ status: "reply", messages, reply: "I went down a bit of a rabbit hole there. Could you ask that another way?" });
  } catch (error) {
    if (error instanceof Anthropic.RateLimitError) {
      return NextResponse.json<GaryResponse>({ status: "error", error: "I'm getting a lot of questions right now. Try again in a moment." }, { status: 429 });
    }
    if (error instanceof Anthropic.AuthenticationError) {
      return NextResponse.json<GaryResponse>({ status: "error", error: "Ask Gary's API key isn't valid. Check ANTHROPIC_API_KEY." }, { status: 502 });
    }
    if (error instanceof Anthropic.APIError) {
      console.error("Ask Gary API error", error.status, error.message);
      return NextResponse.json<GaryResponse>({ status: "error", error: "Something went wrong reaching Gary. Try again." }, { status: 502 });
    }
    console.error("Ask Gary error", error);
    return NextResponse.json<GaryResponse>({ status: "error", error: "Something went wrong. Try again." }, { status: 500 });
  }
}
