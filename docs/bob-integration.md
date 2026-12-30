# Collab server integration

Target source: LucasAlign/sbra (Berks County Collab), Next.js 15 / Auth.js / Drizzle network foundation.

Copy `lib/bob/client.ts` and `app/api/bob/[...path]/route.ts` from this directory to their matching paths in Collab. The proxy uses Collab's `requirePerson()`, canonical person ID and RLS-scoped `withActor()` membership check. It explicitly rejects seed/demo identities and only allows active membership in the SBRA community. It does not issue a paid entitlement simply because a member is signed in.

## Collab server-only secrets

- `BOB_BACKEND_URL`: private service behind HTTPS; non-production localhost HTTP is permitted.
- `BOB_COLLAB_PRIVATE_KEY`: Ed25519 private PEM. NEVER use NEXT_PUBLIC_ or expose it to browser code. Bob receives only the corresponding public PEM.
- `COLLAB_BOB_ORIGIN`: exact Collab public origin, e.g. https://collab.example.com, for mutation origin checks.
- Live Collab database and Auth.js configured. Seed/demo is refused.

## Billing admission and renewal

Wire the server-only `syncBobEntitlement(personId, entitlement)` function to Collab's verified **paid** SBRA subscription authority. The current network schema provides active community membership but an active member row is not proof of payment. The subscription system must provide the verified person ID, monthly window millisecond timestamps, credit limit, monotonically increasing revision, active state and renewable lease (max 24 hours). Persist revisions in that authority. Send updates on purchase, renewal, credit limit change, and suspension/revocation; refresh valid leases in a background job, and send revocation immediately if access is lost. Never call this from the public proxy. No subscription amount or membership tier has been guessed.

## Member UI contract

From Collab's authenticated same-origin interface, call `/api/bob/me` and `/api/bob/usage`. Create a thread with POST `/api/bob/conversations` and JSON `{"agentId":"bob","title":"My assistant"}`. Send a message with POST `/api/bob/conversations/{id}/messages`, JSON `{"text":"Prepare my priorities","mode":"chat"}` and an Idempotency-Key generated once per user submission. Use mode delegate in the Bob conversation for a parallel team assignment. Poll `/api/bob/jobs/{id}` or connect with Accept: text/event-stream to `/api/bob/jobs/{id}/events?after=0`; preserve the cursor across reconnects. The proxy streams the backend response without exposing any assertion or credential. Current frontend route/visual design and paid entitlement source still need integration work.

Error codes: ENTITLEMENT_REQUIRED (inactive/missing paid grant), QUOTA_EXCEEDED (402), MODEL_UNAVAILABLE (503), THREAD_BUSY (409), SBRA_MEMBERSHIP_REQUIRED (403). Existing work can be read in Bob when the paid grant lapses if Collab membership remains active. This adapter is separate from the existing Ask Gary route; it does not replace it or give Bob direct access to Collab's database.

