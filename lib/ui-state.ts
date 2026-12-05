import { nationwideCommunities } from "./nationwide-demo";
import type { Member, UserRole, ViewKey } from "@/lib/types";

export type DisplayPreferences = {
  communityDigest: boolean;
  referralAlerts: boolean;
  compactDirectoryCards: boolean;
  directoryLanguage?: "en" | "es";
};

export type AppLocation = { view: ViewKey; community: string; tool?: string; sub?: string };

export function readAppLocation(hash: string): AppLocation {
  const params = new URLSearchParams(hash.replace(/^#/, ""));
  const candidate = params.get("view");
  const views: ViewKey[] = ["community", "directory", "opportunities", "explore", "referrals", "events", "learn", "tools", "support", "profile", "admin"];
  const view = views.find((item) => item === candidate) ?? "community";
  const requested = params.get("community");
  const community = requested === "berks-latino-chamber" || nationwideCommunities.some(c => c.id === requested) ? requested! : "sbra";
  // An option picked on the home wheel arrives as #view=tools&tool=<id> or
  // #view=<section>&sub=<tab inside it>.
  const location: AppLocation = { view, community };
  const tool = view === "tools" ? params.get("tool") : null;
  const sub = params.get("sub");
  if (tool) location.tool = tool;
  if (sub) location.sub = sub;
  return location;
}

export const defaultDisplayPreferences: DisplayPreferences = {
  communityDigest: true,
  referralAlerts: true,
  compactDirectoryCards: false
};

export function matchesSearch(haystack: string, rawQuery: string): boolean {
  const tokens = rawQuery.trim().toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (tokens.length === 0) return true;
  const normalizedHaystack = haystack.toLocaleLowerCase();
  const words = normalizedHaystack.split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  // "signs" finds "Sign", "plumbers" finds "Plumbing", "roofer" finds "Roofing".
  const serviceStem = (word: string) =>
    word
      .replace(/ies$/, "y")
      .replace(/(ss|x|ch|sh)es$/, "$1")
      .replace(/([^s])s$/, "$1")
      .replace(/(?:ing|ers?)$/, "");
  return tokens.every((token) =>
    normalizedHaystack.includes(token) || words.some((word) => serviceStem(word) === serviceStem(token))
  );
}

export function isValidEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function eligibleReferralMembers(members: Member[], currentMemberId: string): Member[] {
  return members.filter((member) => member.id !== currentMemberId && !member.pending);
}

export function supportAlertDestination(role: UserRole): { view: ViewKey; adminTab?: "support" } {
  return role === "admin" ? { view: "admin", adminTab: "support" } : { view: "support" };
}
