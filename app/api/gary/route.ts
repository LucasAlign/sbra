import Anthropic from "@anthropic-ai/sdk";
import { NextResponse } from "next/server";
import { auth } from "@/auth";
import { isBackendEnabled } from "@/lib/backend";
import { searchLibrary } from "@/lib/gary/knowledge";
import { GARY_RECAP_PROMPT, GARY_SYSTEM_PROMPT } from "@/lib/gary/prompt";
import { SERVER_TOOLS, garyTools, type GaryAction, type GaryToolResult } from "@/lib/gary/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Message = Anthropic.Beta.BetaMessageParam;

type ChatRequest = { mode?: "chat"; messages: Message[]; toolResults?: GaryToolResult[] };
type RecapRequest = { mode: "recap"; transcript: string };

/**
 * The chat response is newline-delimited JSON so the panel can show Gary's
 * words as they arrive. The last event is "actions" (browser tools to run,
 * then POST again with their results), "done", or "error".
 */
export type GaryEvent =
  | { type: "text"; text: string }
  | { type: "tool"; name: string }
  | { type: "actions"; messages: Message[]; pending: GaryAction[]; resolved: GaryToolResult[] }
  | { type: "done"; messages: Message[] }
  | { type: "error"; error: string };

const MODEL = "claude-opus-5-5";
const MAX_SERVER_ROUNDS = 6;
const MAX_MESSAGES = 200;
const MAX_BODY_BYTES = 900_000;

/**
 * Ask Gary is members-only. With the live backend the Auth.js session is
 * required here, so signed-out requests never reach the model. Seed mode has
 * no server-side accounts (its sign-in lives in the browser), so there the
 * panel's sign-in prompt is the only gate; set GARY_SEED_MODE=off to turn the
 * endpoint off entirely in a public seed-mode deployment.
 */
async function caller(): Promise<{ id: string } | null> {
  if (isBackendEnabled()) {
    const session = await auth().catch(() => null);
    return session?.user?.id ? { id: session.user.id } : null;
  }
  return process.env.GARY_SEED_MODE === "off" ? null : { id: "seed" };
}

// Per-caller throttle so one account (or, in seed mode, one IP) can't run up the API bill.
const hits = new Map<string, number[]>();
function throttled(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < 5 * 60_000);
  recent.push(now);
  hits.set(ip, recent);
  return recent.length > 120;
}

let client: Anthropic | null = null;
function getClient() {
  client ??= new Anthropic();
  return client;
}

const errorJson = (error: string, status: number) => NextResponse.json({ type: "error", error } satisfies GaryEvent, { status });

function friendlyError(error: unknown) {
  if (error instanceof Anthropic.RateLimitError) return "I'm getting a lot of questions right now. Try again in a moment.";
  if (error instanceof Anthropic.AuthenticationError) return "Ask Gary's API key isn't valid. Check ANTHROPIC_API_KEY.";
  if (error instanceof Anthropic.APIError) {
    console.error("Ask Gary API error", error.status, error.message);
    return "Something went wrong reaching Gary. Try again.";
  }
  console.error("Ask Gary error", error);
  return "Something went wrong. Try again.";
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

async function recap(transcript: string) {
  const response = await getClient().beta.messages.create({
    model: MODEL,
    max_tokens: 4000,
    betas: ["server-side-fallback-2026-07-01"],
    fallbacks: "default",
    output_config: { effort: "low" },
    system: GARY_RECAP_PROMPT,
    messages: [{ role: "user", content: transcript.slice(-200_000) }]
  });
  if (response.stop_reason === "refusal") return "";
  return response.content
    .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === "text")
    .map((b) => b.text)
    .join("\n")
    .trim();
}

function chatStream(messages: Message[]) {
  const encoder = new TextEncoder();
  return new ReadableStream<Uint8Array>({
    async start(controller) {
      const send = (event: GaryEvent) => controller.enqueue(encoder.encode(`${JSON.stringify(event)}\n`));
      try {
        for (let round = 0; round < MAX_SERVER_ROUNDS; round++) {
          const stream = getClient().beta.messages.stream({
            model: MODEL,
            max_tokens: 32000,
            betas: ["server-side-fallback-2026-07-01"],
            fallbacks: "default",
            thinking: { type: "adaptive" },
            output_config: { effort: "medium" },
            cache_control: { type: "ephemeral" },
            system: GARY_SYSTEM_PROMPT,
            tools: garyTools,
            messages
          });
          for await (const event of stream) {
            if (event.type === "content_block_delta" && event.delta.type === "text_delta") send({ type: "text", text: event.delta.text });
            if (event.type === "content_block_start" && event.content_block.type === "tool_use") send({ type: "tool", name: event.content_block.name });
          }
          const response = await stream.finalMessage();

          if (response.stop_reason === "refusal") {
            send({ type: "text", text: "\n\nThat's not something I can help with here. Ask me about your business or anything in the SBRA app." });
            send({ type: "done", messages });
            return;
          }

          messages.push({ role: "assistant", content: response.content as Anthropic.Beta.BetaContentBlockParam[] });
          if (response.stop_reason !== "tool_use") {
            send({ type: "done", messages });
            return;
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
            send({ type: "actions", messages, pending, resolved });
            return;
          }
          messages.push({
            role: "user",
            content: resolved.map((r) => ({ type: "tool_result" as const, tool_use_id: r.tool_use_id, content: r.content, is_error: r.is_error }))
          });
        }
        send({ type: "text", text: "I went down a bit of a rabbit hole there. Could you ask that another way?" });
        send({ type: "done", messages });
      } catch (error) {
        send({ type: "error", error: friendlyError(error) });
      } finally {
        controller.close();
      }
    }
  });
}

export async function POST(request: Request) {
  if (!process.env.ANTHROPIC_API_KEY && !process.env.ANTHROPIC_AUTH_TOKEN) {
    return errorJson("Ask Gary isn't connected yet. Add an ANTHROPIC_API_KEY to the app's environment to turn him on.", 503);
  }
  const who = await caller();
  if (!who) return errorJson("Sign in to talk to Gary.", 401);
  const ip = request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (throttled(who.id === "seed" ? `ip:${ip}` : `user:${who.id}`)) return errorJson("Let's slow down a little. Try again in a few minutes.", 429);

  const raw = await request.text();
  if (raw.length > MAX_BODY_BYTES) return errorJson("This conversation has gotten too long to send. Try again in a moment.", 413);
  let body: ChatRequest | RecapRequest;
  try {
    body = JSON.parse(raw) as ChatRequest | RecapRequest;
  } catch {
    return errorJson("Bad request.", 400);
  }

  if (body.mode === "recap") {
    try {
      return NextResponse.json({ recap: await recap(String(body.transcript ?? "")) });
    } catch (error) {
      return errorJson(friendlyError(error), 502);
    }
  }

  const messages = Array.isArray(body.messages) ? [...body.messages] : [];
  if (!messages.length || messages.length > MAX_MESSAGES) return errorJson("This conversation has gotten too long to send.", 400);

  // Results from the browser for the client tools of the last assistant turn:
  // every tool_result goes back in one user message, in tool_use order.
  if (body.toolResults?.length) {
    const byId = new Map(body.toolResults.map((r) => [r.tool_use_id, r]));
    messages.push({
      role: "user",
      content: lastAssistantToolUses(messages).map((use) => {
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

  return new Response(chatStream(messages), {
    headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform", "X-Accel-Buffering": "no" }
  });
}
