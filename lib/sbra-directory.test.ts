import assert from "node:assert/strict";
import test from "node:test";
import { sbraBusinessSeed } from "./sbra-directory.generated";
import { directoryCategory, repairDirectoryBusiness } from "./directory-quality";

test("directory repairs known stale copy without replacing custom edits", () => {
  const business = sbraBusinessSeed.find((entry) => entry.name === "Golden Rule Remodeling")!;
  const stale = { ...business, description: "Helping to … Optimize your wealth. Achieve your goals. Protect your dreams. Contact me today to discuss turning your dreams into realities." };
  assert.equal(repairDirectoryBusiness(stale).description, business.description);
  assert.equal(repairDirectoryBusiness({ ...business, description: "My custom profile" }).description, "My custom profile");
});

test("category filters group similar services without translating Spanish categories", () => {
  assert.equal(directoryCategory("Digital Marketing"), directoryCategory("Marketing Consulting"));
  assert.equal(directoryCategory("Comertial Janitorial Services"), "Cleaning & restoration");
  assert.equal(directoryCategory("Restaurante"), "Restaurante");
});

test("directory taxonomy does not publish known source typos", () => {
  const searchable = sbraBusinessSeed
    .flatMap((business) => [business.category, business.description, business.servicesOffered])
    .join("\n");
  assert.doesNotMatch(searchable, /\bComertial\b/);
  assert.doesNotMatch(searchable, /\bManages Service Security Provider\b/);
  assert.doesNotMatch(searchable, /\bcovenient\b/);
});

test("known businesses do not inherit unrelated financial-services descriptions", () => {
  for (const name of ["FXV Digital Design", "GKS Brown Realty", "Golden Rule Remodeling"]) {
    const business = sbraBusinessSeed.find((candidate) => candidate.name === name);
    assert.ok(business, `${name} must remain in the directory`);
    assert.doesNotMatch(business.description, /financial (?:strategy|minds)|wealth accumulation/i, name);
  }
});

test("every SBRA member is filed under one of the directory industries", () => {
  const { DIRECTORY_INDUSTRIES } = require("./directory-quality") as typeof import("./directory-quality");
  const uncategorized = sbraBusinessSeed.filter((business) => !DIRECTORY_INDUSTRIES.includes(directoryCategory(business.category)));
  assert.deepEqual(uncategorized.map((business) => `${business.name} (${business.category})`), []);
});

test("directory search understands plurals, typos, people and plain requests", () => {
  const { searchDirectory } = require("./directory-search") as typeof import("./directory-search");
  const { sbraMemberSeed } = require("./sbra-directory.generated") as typeof import("./sbra-directory.generated");
  const membersOf = (business: { id: string }) => sbraMemberSeed.filter((member) => member.businessId === business.id);
  const top = (query: string) => searchDirectory(sbraBusinessSeed, query, membersOf).results.map((business) => business.name);
  assert.ok(top("signs").includes("Rivco"), "signs finds Rivco");
  assert.ok(top("sign").includes("Rivco"));
  assert.equal(top("plumer")[0], "Service 360 Group", "typo still finds the plumber");
  assert.equal(top("I need someone to fix my roof")[0], "Red Patch Roofing & Contracting, LLC");
  assert.equal(top("lawyer")[0], "Miller Law Group");
  assert.ok(top("accountant").includes("A Mazzo Accounting"));
  assert.ok(top("bryant").includes("Rivco"), "people are found by name");
  assert.ok(top("IT support").includes("Binary IT Solutions"), "IT support finds IT companies");
  assert.deepEqual(top("xyzzy"), []);
});
