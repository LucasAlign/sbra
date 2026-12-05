import assert from "node:assert/strict";
import test from "node:test";

import {
  buildCsv,
  canonicalSupportStatus,
  correctReferralStatus,
  duplicateEvent,
  filterModerationPosts,
  isStaleReferral,
  recordModerationAction,
  updateBusinessProfile,
  validateEventTiming,
  validateEventCapacity
} from "./admin-console";
import type { Business, CommunityEvent, CommunityPost, Referral } from "./types";

test("event capacity rejects invalid limits and protects existing RSVPs", () => {
  for (const capacity of [-1, 0, 1.5, NaN, Infinity]) assert.ok(validateEventCapacity(capacity));
  assert.ok(validateEventCapacity(2, 3));
  assert.equal(validateEventCapacity(3, 3), null);
  assert.equal(validateEventCapacity(undefined, 3), null);
});

test("canonicalSupportStatus maps legacy workflow text to an honest admin state", () => {
  assert.equal(canonicalSupportStatus("Resolved yesterday"), "Resolved");
  assert.equal(canonicalSupportStatus("Closed by staff"), "Resolved");
  assert.equal(canonicalSupportStatus("Assigned to SBRA staff"), "In progress");
  assert.equal(canonicalSupportStatus("Waiting on member match"), "In progress");
  assert.equal(canonicalSupportStatus("New request"), "Open");
});

test("buildCsv escapes commas, quotes, and newlines", () => {
  assert.equal(
    buildCsv([
      ["Metric", "Value"],
      ["Members, active", 85],
      ["Quoted", 'a "value"'],
      ["Line", "one\ntwo"]
    ]),
    'Metric,Value\n"Members, active",85\nQuoted,"a ""value"""\nLine,"one\ntwo"'
  );
});

test("isStaleReferral identifies only open referrals past the threshold", () => {
  const now = Date.UTC(2026, 8, 11);
  const referral = { id: "r1", status: "sent", createdAt: now - 8 * 86_400_000 } as Referral;
  assert.equal(isStaleReferral(referral, now), true);
  assert.equal(isStaleReferral({ ...referral, status: "won" }, now), false);
  assert.equal(isStaleReferral({ ...referral, createdAt: now - 6 * 86_400_000 }, now), false);
});

test("filterModerationPosts supports all, hidden, and visible text search", () => {
  const posts = [
    { id: "p1", author: "Ari", businessName: "Studio 413", category: "Win", body: "Ribbon cutting", hidden: false },
    { id: "p2", author: "Jordan", businessName: "SBRA", category: "Announcement", body: "Deadline", hidden: true }
  ] as CommunityPost[];

  assert.deepEqual(filterModerationPosts(posts, "hidden", "").map((post) => post.id), ["p2"]);
  assert.deepEqual(filterModerationPosts(posts, "all", "studio").map((post) => post.id), ["p1"]);
  assert.deepEqual(filterModerationPosts(posts, "visible", "deadline"), []);
});

test("event helpers preserve duration while duplicating and reject inverted times", () => {
  const event = { id: "e1", title: "Breakfast", startsAt: 1_000, endsAt: 4_600, status: "canceled" } as CommunityEvent;
  assert.equal(validateEventTiming(5_000, 4_999), "End time must be after the start time.");
  assert.equal(validateEventTiming(5_000, 6_000), null);
  assert.deepEqual(duplicateEvent(event, "e2", 11_000), {
    ...event, id: "e2", title: "Breakfast (copy)", startsAt: 11_000, endsAt: 14_600, status: "scheduled"
  });
});

test("referral corrections retain a privacy-safe audit trail", () => {
  const referral = { id: "r1", status: "sent", createdAt: 100 } as Referral;
  const corrected = correctReferralStatus(referral, "won", "Jordan", 500, "Confirmed with receiver");
  assert.equal(corrected.status, "won");
  assert.equal(corrected.closedAt, 500);
  assert.deepEqual(corrected.adminAudit, [{
    at: 500, actor: "Jordan", fromStatus: "sent", toStatus: "won", note: "Confirmed with receiver"
  }]);
  assert.equal("prospectContact" in corrected.adminAudit![0], false);
});

test("business profile updates trim editable directory fields", () => {
  const business = { id: "b1", name: "Old", tier: "solo" } as Business;
  const updated = updateBusinessProfile(business, {
    name: " New Name ", category: " Legal ", description: " About ", servicesOffered: " Contracts ",
    referralsWanted: " Founders ", website: " https://example.test ", address: " 1 Main ", city: " Reading "
  });
  assert.equal(updated.name, "New Name");
  assert.equal(updated.city, "Reading");
  assert.equal(updated.tier, "solo");
});

test("moderation actions require a reason and append visible history", () => {
  const post = { id: "p1", hidden: false } as CommunityPost;
  assert.throws(() => recordModerationAction(post, "hidden", " ", "Jordan", 50), /reason/i);
  const hidden = recordModerationAction(post, "hidden", "Off-topic solicitation", "Jordan", 50);
  assert.equal(hidden.hidden, true);
  assert.equal(hidden.moderationReason, "Off-topic solicitation");
  assert.deepEqual(hidden.moderationHistory, [
    { at: 50, actor: "Jordan", action: "hidden", reason: "Off-topic solicitation" }
  ]);
});

test("attention list puts approvals, open support, stale referrals and this week's events in order", async () => {
  const { attentionItems, timeAgo, sectorFor, pct } = await import("./admin-console");
  const now = Date.UTC(2026, 11, 5, 12);
  const day = 86_400_000;
  const items = attentionItems({
    members: [{ id: "m1", name: "Dana", title: "Owner", businessId: "b1", pending: true }, { id: "m2", name: "Sam", title: "", businessId: "b1" }],
    businessName: () => "Acme",
    memberName: (id) => ({ m1: "Dana", m2: "Sam" })[id],
    requests: [
      { id: "r1", title: "Help", category: "Tools", status: "Open", createdAt: now - 2 * day, authorId: "m2" },
      { id: "r2", title: "Done", category: "Tools", status: "Resolved" },
      { id: "r3", title: "Working", category: "Tools", status: "In progress" }
    ],
    referrals: [
      { id: "x1", kind: "lead", giverId: "m1", receiverId: "m2", need: "", status: "sent", createdAt: now - 9 * day },
      { id: "x2", kind: "lead", giverId: "m1", receiverId: "m2", need: "", status: "sent", createdAt: now - 2 * day }
    ] as Referral[],
    events: [
      { id: "e1", title: "Mingle", startsAt: now + 2 * day, capacity: 40 },
      { id: "e2", title: "Later", startsAt: now + 20 * day },
      { id: "e3", title: "Off", startsAt: now + day, status: "canceled" }
    ] as CommunityEvent[],
    going: () => 12,
    now
  });
  assert.deepEqual(items.map((i) => `${i.kind}:${i.id}`), ["approval:m1", "support:r1", "referral:x1", "event:e1"]);
  assert.equal(items[0].detail, "Owner · Acme");
  assert.equal(items[1].detail, "Tools · Sam · 2 days ago");
  assert.equal(items[2].detail, "No answer for 9 days");
  assert.match(items[3].detail, /12 going of 40$/);
  assert.equal(timeAgo(now - 90 * 60_000, now), "2 hours ago");
  assert.equal(timeAgo(now - 30_000, now), "just now");
  assert.equal(sectorFor("Hearing aids"), "Health & wellness");
  assert.equal(sectorFor("Widgets"), "Other services");
  assert.equal(pct(1, 3), 33);
});
