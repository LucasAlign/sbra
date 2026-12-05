import assert from "node:assert/strict";
import test from "node:test";
import { LIBRARY_TOPICS, libraryItems, podcastTopic, searchLibrary, splitEpisodeTitle } from "./library";

const titles = (q: string) => searchLibrary(libraryItems, q).map((i) => i.title);

test("every podcast and current article has a library topic", () => {
  for (const item of libraryItems.filter((i) => i.kind !== "video" && !i.archived)) {
    assert.ok(item.topic && LIBRARY_TOPICS.includes(item.topic), `${item.title} has no topic`);
  }
});

test("episode titles split on the last 'with' and topics ignore the guest's name", () => {
  assert.deepEqual(splitEpisodeTitle("Part 3: Dealing with Difficult Challenges as a Leader with Gary Seibert"), {
    name: "Part 3: Dealing with Difficult Challenges as a Leader",
    guest: "Gary Seibert"
  });
  assert.equal(podcastTopic("Long Term Success Using Customer First Method with Dr. Mindy Brudereck"), "Marketing & sales");
  assert.equal(podcastTopic("The Truth About Health Insurance with Evan Markwood"), "Money & legal");
  assert.equal(podcastTopic("Are You Prepared for a Cyber Attack with Alex Thomas"), "Tech & security");
});

test("library search handles word forms, guests, topics and everyday words", () => {
  assert.ok(titles("leaders").includes("Part 2: Building Your Leadership Team"));
  assert.equal(titles("seo")[0], "Power Marketing and Mastering SEO");
  assert.ok(searchLibrary(libraryItems, "gary").every((i) => i.guest.startsWith("Gary")));
  assert.equal(titles("grants").length, 3);
  assert.ok(titles("how to hire").includes("Remote Work, Hiring, and HR Necessities"));
  assert.ok(titles("covid").includes("How to Actually Get PPP Forgiveness"));
  assert.deepEqual(titles("xyzzy"), []);
});
