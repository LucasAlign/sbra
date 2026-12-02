import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";

const dir = mkdtempSync(path.join(tmpdir(), "gary-"));
writeFileSync(
  path.join(dir, "engage.md"),
  "---\ntitle: How to Engage Your Employees\nurl: https://example.com/engage\n---\nEngaged employees treat customers better.\n\nRecognition matters more than perks."
);
writeFileSync(path.join(dir, "pricing.txt"), "# Pricing With Confidence\n\nRaise prices when demand outpaces capacity.");
writeFileSync(path.join(dir, "README.md"), "Not indexed: employees employees employees");
process.env.GARY_CONTENT_DIR = dir;

const lib = import("./knowledge");
const searchLibrary = async (q: string) => (await lib).searchLibrary(q);
const libraryStats = async () => (await lib).libraryStats();

test("indexes article files, skipping the README", async () => {
  assert.equal((await libraryStats()).articleCount, 2);
});

test("finds Gary's article with its front-matter title and link", async () => {
  const [top] = await searchLibrary("how do I engage my employees");
  assert.equal(top.title, "How to Engage Your Employees");
  assert.equal(top.url, "https://example.com/engage");
  assert.equal(top.kind, "article");
  assert.match(top.excerpt, /Recognition/);
});

test("uses the first heading as the title when there is no front matter", async () => {
  const [top] = await searchLibrary("raise prices");
  assert.equal(top.title, "Pricing With Confidence");
});

test("includes Gary's podcast episodes from the SBRA catalog", async () => {
  const hits = await searchLibrary("leadership team");
  assert.ok(hits.some((h) => h.kind === "podcast" && /Gary Seibert/.test(h.title)));
});

test("returns nothing for an empty query", async () => {
  assert.deepEqual(await searchLibrary("the and of"), []);
});
