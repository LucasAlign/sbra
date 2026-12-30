import { and, eq } from "drizzle-orm";
import { auth } from "@/auth";
import { isBackendEnabled } from "@/lib/backend";
import { requirePerson } from "@/lib/network/server";
import { withActor } from "@/lib/db/context";
import { communities, personCommunityMemberships } from "@/lib/db/network-schema";
import { allowedMemberPath, callBobForMember } from "@/lib/bob/client";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
type RouteContext = { params: Promise<{ path: string[] }> };
const error = (status: number, code: string, message: string) =>
  Response.json({ error: { code, message } }, { status, headers: { "Cache-Control": "no-store" } });

async function readJsonBody(request: Request): Promise<string> {
  if (request.headers.get("content-type")?.split(";")[0] !== "application/json") throw new Error("CONTENT_TYPE");
  if (Number(request.headers.get("content-length")) > 80_000) throw new Error("BODY_TOO_LARGE");
  const reader = request.body?.getReader();
  if (!reader) throw new Error("CONTENT_TYPE");
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > 80_000) { await reader.cancel(); throw new Error("BODY_TOO_LARGE"); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return Buffer.concat(chunks).toString("utf8");
}

async function route(request: Request, context: RouteContext) {
  if (!isBackendEnabled()) return error(503, "LIVE_BACKEND_REQUIRED", "Bob is unavailable in seed/demo mode.");
  const { path } = await context.params;
  const allowed = allowedMemberPath(request.method, path);
  if (!allowed) return error(404, "NOT_FOUND", "Unknown Bob member API route.");
  if (request.method !== "GET") {
    const trustedOrigin = process.env.COLLAB_BOB_ORIGIN;
    if (!trustedOrigin || request.headers.get("origin") !== trustedOrigin) return error(403, "ORIGIN_REJECTED", "Invalid request origin.");
  }

  // The public proxy uses Auth.js and Collab's canonical identity module, not
  // a person ID, tenant, subscription, role, or credit limit from the client.
  const session = await auth().catch(() => null);
  if (!session?.user?.id || !session.user.id.startsWith("google:")) return error(401, "SIGN_IN_REQUIRED", "Sign in to use Bob.");
  try {
    const { db, person } = await requirePerson();
    const membership = await withActor(db, person.id, tx => tx.select({ id: communities.id })
      .from(personCommunityMemberships).innerJoin(communities, eq(communities.id, personCommunityMemberships.communityId))
      .where(and(eq(personCommunityMemberships.personId, person.id), eq(personCommunityMemberships.communityId, "sbra"),
        eq(personCommunityMemberships.status, "active"), eq(communities.status, "active"))).limit(1));
    if (!membership.length) return error(403, "SBRA_MEMBERSHIP_REQUIRED", "An active SBRA membership is required.");

    // Bob independently gates all AI work on a signed, currently active paid
    // entitlement. This route never creates or renews one from membership alone.
    const acceptsStream = request.headers.get("accept") === "text/event-stream" && /\/events$/.test(allowed);
    const bodyRequired = request.method === "PATCH" || (request.method === "POST" && !/\/(cancel|run)$/.test(allowed));
    let body: string | undefined;
    if (bodyRequired) {
      try { body = await readJsonBody(request); }
      catch (e) { return error((e as Error).message === "BODY_TOO_LARGE" ? 413 : 415, (e as Error).message, "Invalid JSON request body."); }
    }
    const response = await callBobForMember(person.id, allowed, request.method, {
      body, after: new URL(request.url).searchParams.get("after") ?? undefined, idempotencyKey: request.headers.get("idempotency-key") ?? undefined,
      stream: acceptsStream, signal: request.signal
    });
    return new Response(response.body, { status: response.status, headers: {
      "Content-Type": response.headers.get("content-type") ?? "application/json",
      "Cache-Control": "no-store", "X-Accel-Buffering": "no"
    } });
  } catch {
    return error(502, "BOB_UNAVAILABLE", "Bob could not be reached. Try again later.");
  }
}

export const GET = route;
export const POST = route;
export const PATCH = route;
export const DELETE = route;

