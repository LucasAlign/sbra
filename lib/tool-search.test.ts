import assert from "node:assert/strict";
import test from "node:test";
import { searchTools } from "./tool-search";

const tools = [
  { id: "invoice-quote", name: "Invoice & Quote Generator", tagline: "Branded invoices and estimates in minutes", description: "" },
  { id: "pricing-margin", name: "Pricing & Margin Calculator", tagline: "Price for profit, not guesswork", description: "" },
  { id: "tax-calendar", name: "Tax & Compliance Calendar", tagline: "Never miss a deadline", description: "" },
  { id: "networking-crm", name: "Networking CRM", tagline: "Know who needs attention", description: "" },
  { id: "doc-templates", name: "Document Template Library", tagline: "Contracts, NDAs, proposals", description: "" }
];
const first = (q: string) => searchTools(tools, q)[0]?.id;

test("tool search understands what people want to do", () => {
  assert.equal(first("bill a client"), "invoice-quote");
  assert.equal(first("how much should I charge"), "pricing-margin");
  assert.equal(first("taxes"), "tax-calendar");
  assert.equal(first("follow up with leads"), "networking-crm");
  assert.equal(first("contract"), "doc-templates");
  assert.deepEqual(searchTools(tools, "xyzzy"), []);
  assert.equal(searchTools(tools, "").length, tools.length);
});
