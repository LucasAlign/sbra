"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactElement } from "react";
import { hasLeadContact, invoiceReadinessError } from "@/lib/member-validation";
import { validateEventCapacity } from "@/lib/admin-console";
import { directoryCategory, repairDirectoryBusiness } from "@/lib/directory-quality";
import { LoginIntroduction } from "./login-introduction";
import { SbraMark } from "./launch/sbra-mark";
import { GARY_ACTION_EVENT, type GaryActionDetail } from "./gary/actions";
import { CommunitySwitcher } from "./community-switcher";
import { NetworkExplorer } from "./network-explorer";
import { memberNavigation } from "@/lib/navigation";
import {
  createLiveComment,
  createLiveEvent,
  createLivePost,
  createLiveReferral,
  createLiveSupportRequest,
  getLiveServices,
  loadOrCreateUserProfile,
  saveUserProfile,
  setLiveCheckIn,
  setLiveRsvp,
  signInWithEmailPassword,
  signInForRole,
  toggleLiveReaction,
  updateLiveReferral,
  watchComments,
  watchEvents,
  watchPosts,
  watchReferrals,
  watchSupportRequests,
  type LiveUserProfile
} from "@/lib/data";
import { AdminView, type AdminTab } from "@/components/admin-view";
import { BusinessCrmTool } from "@/components/networking-crm-tool";
import type { Session } from "next-auth";
import { signIn as authSignIn, signOut as authSignOut, useSession } from "next-auth/react";
import * as backendActions from "@/app/actions";
import { loadTool, saveTool, downloadToolData, importToolData, previewToolData, TOOL_KEYS, type ImportPreview } from "@/lib/tool-storage";
import { APP_KEYS, membersKey, businessesKey, loadCollection, saveCollection, loadValue, saveValue, clearValue, clearAppData } from "@/lib/app-storage";
import { parseRosterFile } from "@/lib/importers";
import { normalizeCrmStore } from "@/lib/crm";
import { nationwideSeed, nationwideCommunities, showcaseMember, showcaseAdmin, demoToolSamples, demoCrmStore } from "@/lib/nationwide-demo";
import { communityOrganizations, getCommunityOrganization } from "@/lib/organizations";
import { brandFor } from "@/lib/brand";
import { sbraArticles, sbraPodcastEpisodes, sbraSupportResources, sbraVideoResources } from "@/lib/sbra-content";
import { REFERRAL_SENT_POINTS, REFERRAL_WON_BONUS_POINTS, referralPointsForStatus } from "@/lib/referral-points";
import {
  defaultDisplayPreferences,
  eligibleReferralMembers,
  isValidEmail,
  matchesSearch,
  readAppLocation,
  supportAlertDestination,
  type DisplayPreferences
} from "@/lib/ui-state";
import { latinoBusinessSeed, latinoMemberSeed } from "@/lib/latino-directory";
import {
  businessSeed,
  commentSeed,
  communityPosts,
  eventSeed,
  initials,
  learningModules,
  memberSeed,
  reactionSeed,
  referralSeed,
  rsvpSeed,
  supportCategories,
  supportRequests,
  viewTitles
} from "@/lib/seed-data";
import {
  eventTypeLabels,
  postCategories,
  referralStatusLabels,
  tierLabels,
  type Business,
  type Comment,
  type CommunityPost,
  type EventType,
  type Member,
  type MembershipTier,
  type PostAttachment,
  type Reaction,
  type Referral,
  type ReferralKind,
  type ReferralStatus,
  type Rsvp,
  type RsvpStatus,
  type CommunityEvent,
  type SupportRequest,
  type UserRole,
  type ViewKey
} from "@/lib/types";

// Firebase removed (seed-first, decision #6). These stubs preserve the call
// sites; they never run while getLiveServices() returns null. When the backend
// is wired, real auth replaces them.
const onAuthStateChanged = (
  _auth: unknown,
  _next: (user: unknown) => void
): (() => void) => () => {};
const signOut = async (_auth: unknown): Promise<void> => {};

// Demo login credentials for seed mode (no backend). These are the only
// accepted email/password pairs when running on seed data — one member, one
// admin. They are no longer surfaced on the login screen.
// They carry no security: seed mode has no real backend or private data.
type DemoAccount = { email: string; password: string; role: UserRole; label: string };
const DEMO_ACCOUNTS: DemoAccount[] = [
  { email: "member@sbra.demo", password: "sbrademo", role: "member", label: "Member" },
  { email: "admin@sbra.demo", password: "sbrademo", role: "admin", label: "Admin" }
];

type MemberTextField = "name" | "title" | "email" | "phone" | "bio";
type DraftPostAttachment = PostAttachment & { file?: File };

// A sent referral with no outcome after this many days is surfaced as a nudge.
const STALE_REFERRAL_DAYS = 7;
// Rolling window for the top-givers leaderboard. A calendar month reads empty
// near the 1st; a rolling window always reflects recent giving activity.
const LEADERBOARD_WINDOW_DAYS = 30;
const REFERRAL_DAY_MS = 24 * 60 * 60 * 1000;

function isReferralStale(referral: Referral, now: number): boolean {
  return referral.status === "sent" && now - referral.createdAt >= STALE_REFERRAL_DAYS * REFERRAL_DAY_MS;
}

const demoAdminMember: Member = {
  id: "demo-admin",
  role: "admin",
  businessId: "sbra-administration",
  name: "Jordan Lee",
  title: "SBRA Administrator",
  email: "admin@sbra.demo",
  phone: "",
  bio: "Manages SBRA membership, reporting, and community operations.",
  isOwner: false
};

type ReferralDraft = {
  kind: ReferralKind;
  receiverId: string;
  introducedMemberId: string;
  prospectName: string;
  prospectContact: string;
  need: string;
};

const emptyReferralDraft: ReferralDraft = {
  kind: "lead",
  receiverId: "",
  introducedMemberId: "",
  prospectName: "",
  prospectContact: "",
  need: ""
};

type EventDraft = {
  title: string;
  type: EventType;
  description: string;
  startsAt: string; // datetime-local value
  venueName: string;
  venueAddress: string;
  cost: string;
  capacity: string;
};

const emptyEventDraft: EventDraft = {
  title: "",
  type: "mingle",
  description: "",
  startsAt: "",
  venueName: "",
  venueAddress: "",
  cost: "0",
  capacity: ""
};

type OnboardingDraft = {
  name: string;
  email: string;
  title: string;
  phone: string;
  bio: string;
  mode: "create" | "join";
  businessName: string;
  category: string;
  city: string;
  servicesOffered: string;
  referralsWanted: string;
  joinBusinessId: string;
};

const emptyOnboardingDraft: OnboardingDraft = {
  name: "",
  email: "",
  title: "Owner",
  phone: "",
  bio: "",
  mode: "create",
  businessName: "",
  category: "",
  city: "",
  servicesOffered: "",
  referralsWanted: "",
  joinBusinessId: ""
};

function slugify(value: string) {
  return (
    value
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/(^-|-$)/g, "") || "biz"
  );
}

type GlobalSearchResult = {
  id: string;
  label: string;
  detail: string;
  view: ViewKey;
  businessId?: string;
};

const memberFields: MemberTextField[] = ["name", "title", "email", "phone", "bio"];

type NavItem = { key: ViewKey; label: string; count: string; icon: ViewKey; adminOnly?: boolean };

const navItems: NavItem[] = [
  { key: "community", label: "Home", count: "12", icon: "community" },
  { key: "directory", label: "Directory", count: "Members", icon: "directory" },
  { key: "opportunities", label: "Opportunities", count: "Requests & offers", icon: "community" },
  { key: "referrals", label: "Connections", count: "Referrals", icon: "referrals" },
  { key: "events", label: "Events", count: "Mingles", icon: "events" },
  { key: "learn", label: "Learn", count: String(sbraPodcastEpisodes.length + sbraArticles.length), icon: "learn" },
  { key: "tools", label: "Tools", count: "Kit", icon: "tools" },
  { key: "support", label: "Support", count: String(sbraSupportResources.length), icon: "support" },
  { key: "profile", label: "Profile", count: "You", icon: "profile" },
  { key: "admin", label: "Manage community", count: "Admin", icon: "admin", adminOnly: true }
];

const primaryNavKeys: ViewKey[] = memberNavigation.map(item => item.key);

// Business Tools hub. Skeleton only for now: each tool renders a placeholder
// detail panel; the real calculators/generators get built in later per tool.
type ToolStatus = "soon" | "beta";
type ToolDef = {
  id: string;
  name: string;
  tagline: string;
  description: string;
  icon: string;
  status: ToolStatus;
};
type ToolCategory = {
  key: string;
  title: string;
  blurb: string;
  tools: ToolDef[];
};

const toolCategories: ToolCategory[] = [
  {
    key: "money",
    title: "Money & Finance",
    blurb: "Know your numbers — price right, bill fast, and see what referrals are worth.",
    tools: [
      {
        id: "referral-roi",
        name: "Referral Points",
        tagline: "Track the connections you create",
        description:
          "See points earned from referrals sent and successful referrals marked Won.",
        icon: "🏆",
        status: "soon"
      },
      {
        id: "invoice-quote",
        name: "Invoice & Quote Generator",
        tagline: "Branded invoices and estimates in minutes",
        description:
          "Fill in a client and line items to produce a clean, branded invoice or quote you can download and send.",
        icon: "🧾",
        status: "soon"
      },
      {
        id: "pricing-margin",
        name: "Pricing & Margin Calculator",
        tagline: "Price for profit, not guesswork",
        description:
          "Enter costs and a target margin to get your price, markup, and break-even units at a glance.",
        icon: "🏷️",
        status: "soon"
      },
      {
        id: "loan-cashflow",
        name: "Loan & Cash-Flow Estimator",
        tagline: "See your runway before you commit",
        description:
          "Model loan payments, runway, and a simple 90-day cash-flow forecast so financing decisions are clear.",
        icon: "📉",
        status: "soon"
      }
    ]
  },
  {
    key: "growth",
    title: "Marketing & Networking",
    blurb: "Fill the pipeline and stay top-of-mind with the people you meet.",
    tools: [
      {
        id: "marketing-content",
        name: "Marketing Content Generator",
        tagline: "Draft posts and emails in seconds",
        description:
          "Answer a few prompts and generate ready-to-edit social posts, email blurbs, and promos in your voice.",
        icon: "✍️",
        status: "soon"
      },
      {
        id: "networking-crm",
        name: "Networking CRM",
        tagline: "Know who needs attention and keep every opportunity moving",
        description:
          "A simple business CRM with a daily worklist, contacts, follow-up tasks, opportunities, activity history, referral import, and CSV export.",
        icon: "🤝",
        status: "soon"
      }
    ]
  },
  {
    key: "strategy",
    title: "Strategy & Performance",
    blurb: "Step back, size up the business, and track the goals that move it.",
    tools: [
      {
        id: "health-scorecard",
        name: "Business Health Scorecard",
        tagline: "A quick check-up across your business",
        description:
          "A short self-assessment across marketing, finance, operations, and sales that scores your business and points to next steps.",
        icon: "🩺",
        status: "soon"
      },
      {
        id: "goal-kpi",
        name: "Goal & KPI Tracker",
        tagline: "Set targets, watch them move",
        description:
          "Set quarterly goals and KPIs, log progress, and see momentum with simple visual progress bars.",
        icon: "🎯",
        status: "soon"
      }
    ]
  },
  {
    key: "resources",
    title: "Templates & Resources",
    blurb: "Grab-and-go documents, checklists, and business resources.",
    tools: [
      {
        id: "doc-templates",
        name: "Document Template Library",
        tagline: "Contracts, NDAs, proposals — ready to fill",
        description:
          "A library of common business documents you can download, customize, and use right away.",
        icon: "📄",
        status: "soon"
      },
      {
        id: "breakeven-onepager",
        name: "Break-even & Margin One-Pagers",
        tagline: "Printable cheat sheets for your numbers",
        description:
          "Clean one-page break-even and profit-margin worksheets to plan and share.",
        icon: "📊",
        status: "soon"
      },
      {
        id: "tax-calendar",
        name: "Tax & Compliance Calendar",
        tagline: "Never miss a deadline",
        description:
          "Key tax and compliance dates with reminders so filings and renewals don't sneak up on you.",
        icon: "🗓️",
        status: "soon"
      },
      {
        id: "grant-finder",
        name: "Grant & Local Resource Finder",
        tagline: "Money and help near you",
        description:
          "Find grants, loans, and local programs — Berks LaunchBox, SBA, and county resources — matched to your business.",
        icon: "🧭",
        status: "soon"
      }
    ]
  }
];

// Every member tool, flattened across categories — surfaced as a full toolkit
// strip on the community home page so members can reach any tool in one click.
const allTools: ToolDef[] = toolCategories.flatMap((category) => category.tools);

type MemberAd = { sponsor: string; headline: string; copy: string; action: string; logo: string; tone: string };

const mockAds: MemberAd[] = [
  {
    sponsor: "Power Marketing International",
    headline: "Build a website designed to turn attention into leads.",
    copy: "Web design, online advertising, SEO, and social media support from an SBRA member.",
    action: "Member spotlight",
    logo: "https://irp.cdn-website.com/43c3ee7c/dms3rep/multi/opt/PMI-Logo-Black-150w.png",
    tone: "navy"
  },
  {
    sponsor: "Diamond Credit Union",
    headline: "A local financial partner for personal and business milestones.",
    copy: "Member-owned banking solutions built around the financial success of the people they serve.",
    action: "Meet the member",
    logo: "https://diamondcu.org/wp-content/uploads/2025/05/logo.png",
    tone: "sage"
  },
  {
    sponsor: "Precision Hearing Aid Center",
    headline: "Hear more of the moments that matter.",
    copy: "Local hearing evaluations, professional fittings, and ongoing hearing-aid service.",
    action: "Member spotlight",
    logo: "https://precisionhac.com/wp-content/uploads/2023/06/precisionhearingaidcenter-logofull-copy-v3-1.jpg",
    tone: "gold"
  },
  {
    sponsor: "Reading Dermatology Associates",
    headline: "Thoughtful skin care for every stage of life.",
    copy: "Medical and cosmetic dermatology for patients ranging from infants to seniors.",
    action: "Meet the member",
    logo: "https://readingderm.com/wp-content/uploads/2026/04/Logo.svg",
    tone: "coral"
  },
  {
    sponsor: "Security Service Company",
    headline: "Local security experience you can build around.",
    copy: "Security-system solutions from a Berks County SBRA member serving homes and businesses.",
    action: "Member spotlight",
    logo: "https://securityservicecompany.com/img/2022/12/SSC-Logo.svg",
    tone: "blue"
  }
];

function splitList(value: string) {
  return value
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

const focusableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[tabindex]:not([tabindex="-1"])'
].join(",");

function useDialogFocus(onClose: () => void, open = true) {
  const dialogRef = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  useEffect(() => {
    if (!open || !dialogRef.current) return;
    const dialog = dialogRef.current;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusable = () => Array.from(dialog.querySelectorAll<HTMLElement>(focusableSelector))
      .filter((element) => !element.hidden && element.getAttribute("aria-hidden") !== "true");
    (focusable()[0] ?? dialog).focus();

    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        closeRef.current();
        return;
      }
      if (event.key !== "Tab") return;
      const items = focusable();
      if (items.length === 0) {
        event.preventDefault();
        dialog.focus();
        return;
      }
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [open]);

  return dialogRef;
}

export function SBRAApp() {
  const liveServices = useMemo(() => getLiveServices(), []);
  const backendEnabled = Boolean(liveServices);
  const dbEnabled = false; // Live persistence is handled by NetworkWorkspace.
  // Keep demo edits across reloads when no live service owns the data.
  const persistLocal = !dbEnabled && !liveServices;
  // The server cannot see browser storage. Keep the server and first client
  // render on the same loading shell, then reveal restored demo state after
  // hydration so a saved role or collection cannot change the initial markup.
  const [clientReady, setClientReady] = useState(false);
  // Session is fed in by <SessionBridge>, mounted only in backend mode so that
  // useSession() (and its /api/auth/session fetch) never runs in seed mode.
  const [session, setSession] = useState<Session | null>(null);
  const [role, setRole] = useState<UserRole | null>(() => {
    if (!persistLocal) return null;
    const stored = loadValue<{ role?: unknown } | null>(APP_KEYS.session, null);
    return stored?.role === "member" || stored?.role === "admin" ? stored.role : null;
  });
  const [liveProfile, setLiveProfile] = useState<LiveUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(backendEnabled);
  const [liveNote, setLiveNote] = useState(
    backendEnabled
      ? "Backend connected. Sign in to load live data."
      : "Demo mode: running on seed data. Sign in as a member or admin to explore."
  );
  const [loginEmail, setLoginEmail] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [loginRole, setLoginRole] = useState<UserRole>("member");
  const garyActionRef = useRef<((name: string, input: Record<string, unknown>) => string) | undefined>(undefined);
  const [activeView, setActiveView] = useState<ViewKey>("community");
  const [adminInitialTab, setAdminInitialTab] = useState<AdminTab | undefined>();
  // When a home-page quick link opens a specific tool, we stash its id here and
  // navigate to the Tools view, which reads and clears it on mount.
  const [pendingToolId, setPendingToolId] = useState<string | null>(null);
  const [activeOrganizationId, setActiveOrganizationId] = useState("sbra");
  const activeOrganization = getCommunityOrganization(activeOrganizationId);
  const nationalDemo = nationwideCommunities.find(c => c.id === activeOrganizationId);
  const collectionKey = (key: string, id = activeOrganizationId) => id.startsWith("demo-") ? `${key}.${id}` : key;
  // Language and the demo's enabled features are independent settings.
  const communityBrand = brandFor(activeOrganization.locale, { directoryOnly: activeOrganization.directoryOnly });
  // Keeps the active destination scrolled into view within the horizontally
  // scrollable mobile nav bar, so the selected tab is always visible.
  const activeNavRef = useRef<HTMLButtonElement | null>(null);
  const [members, setMembers] = useState<Member[]>(() =>
    persistLocal ? loadCollection(membersKey(activeOrganizationId), memberSeed) : memberSeed
  );
  const [businesses, setBusinesses] = useState<Business[]>(() =>
    persistLocal ? loadCollection(businessesKey(activeOrganizationId), businessSeed).map(repairDirectoryBusiness) : businessSeed
  );
  const [posts, setPosts] = useState<CommunityPost[]>(() =>
    persistLocal ? loadCollection(APP_KEYS.posts, communityPosts) : communityPosts
  );
  const [requests, setRequests] = useState<SupportRequest[]>(() =>
    persistLocal ? loadCollection(APP_KEYS.requests, supportRequests) : supportRequests
  );
  const [referrals, setReferrals] = useState<Referral[]>(() =>
    persistLocal ? loadCollection(APP_KEYS.referrals, referralSeed) : referralSeed
  );
  const [referralComposerOpen, setReferralComposerOpen] = useState(false);
  const [editingReferralId, setEditingReferralId] = useState<string | null>(null);
  const [memberNotice, setMemberNotice] = useState("");
  const [referralDraft, setReferralDraft] = useState<ReferralDraft>(emptyReferralDraft);
  const [events, setEvents] = useState<CommunityEvent[]>(() =>
    persistLocal ? loadCollection(APP_KEYS.events, eventSeed) : eventSeed
  );
  const [rsvps, setRsvps] = useState<Rsvp[]>(() =>
    persistLocal ? loadCollection(APP_KEYS.rsvps, rsvpSeed) : rsvpSeed
  );
  const [eventComposerOpen, setEventComposerOpen] = useState(false);
  const [eventDraft, setEventDraft] = useState<EventDraft>(emptyEventDraft);
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingDraft, setOnboardingDraft] = useState<OnboardingDraft>(emptyOnboardingDraft);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [activeBusiness, setActiveBusiness] = useState<Business | null>(null);
  const [activeMember, setActiveMember] = useState<Member | null>(null);
  const [draftMember, setDraftMember] = useState<Member | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [postDraft, setPostDraft] = useState("");
  const [postCategory, setPostCategory] = useState<string>("General");
  const [postAttachments, setPostAttachments] = useState<DraftPostAttachment[]>([]);
  const [comments, setComments] = useState<Comment[]>(() =>
    persistLocal ? loadCollection(APP_KEYS.comments, commentSeed) : commentSeed
  );
  const [reactions, setReactions] = useState<Reaction[]>(() =>
    persistLocal ? loadCollection(APP_KEYS.reactions, reactionSeed) : reactionSeed
  );
  const [openComments, setOpenComments] = useState<string[]>([]);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [globalSearchOpen, setGlobalSearchOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState("");
  const [alertsOpen, setAlertsOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [preferences, setPreferences] = useState<DisplayPreferences>(() =>
    ({ ...defaultDisplayPreferences, ...loadValue<Partial<DisplayPreferences>>(APP_KEYS.preferences, {}) })
  );
  const brand = { ...communityBrand, spanish: communityBrand.spanish && preferences.directoryLanguage !== "en" };
  const settingsButtonRef = useRef<HTMLButtonElement | null>(null);
  const settingsPopoverRef = useRef<HTMLDivElement | null>(null);
  const [supportCategory, setSupportCategory] = useState(supportCategories[0]);
  const [supportDetail, setSupportDetail] = useState("");
  const [focusSupportRequest, setFocusSupportRequest] = useState(false);
  const [adminNote, setAdminNote] = useState("Choose an admin tool to preview the next operational workflow.");
  const [importNote, setImportNote] = useState(
    "Upload CSV or Excel columns like name, business, category, email, phone, city, services, referralsWanted."
  );

  const businessById = useMemo(() => {
    const map = new Map<string, Business>();
    businesses.forEach((business) => map.set(business.id, business));
    return map;
  }, [businesses]);

  // Directory / team listings exclude members still awaiting admin approval —
  // they surface only in the admin approval queue until activated.
  const membersByBusiness = useMemo(() => {
    const map = new Map<string, Member[]>();
    members.forEach((member) => {
      if (member.pending) return;
      const list = map.get(member.businessId) ?? [];
      list.push(member);
      map.set(member.businessId, list);
    });
    return map;
  }, [members]);

  const memberById = useMemo(() => {
    const map = new Map<string, Member>();
    members.forEach((member) => map.set(member.id, member));
    return map;
  }, [members]);

  // The signed-in person is stable while they browse another community. The
  // active directory changes tenant context, never the actor's identity.
  const currentMember = liveProfile ?? (nationalDemo ? (role === "admin" ? showcaseAdmin : showcaseMember) : (role === "admin" ? demoAdminMember : memberSeed[0]));
  const currentBusiness = currentMember
    ? businessById.get(currentMember.businessId) ?? businessSeed.find((business) => business.id === currentMember.businessId)
    : undefined;

  // What members actually see in the feed: moderator-hidden posts are dropped,
  // and admin-pinned posts float to the top (newest pin first). Admin moderation
  // works off the raw `posts` list so hidden posts stay reachable there.
  const feedPosts = useMemo(() => {
    const visible = posts.filter((post) => !post.hidden);
    const rank = (post: CommunityPost) => (post.pinned ? 1 : 0);
    return [...visible].sort((a, b) => rank(b) - rank(a));
  }, [posts]);

  // Persist in-app edits to localStorage (seed-first). The roster is keyed by the
  // active organization so each directory keeps its own edits; the community
  // collections are shared. Skipped entirely when a live backend owns the data.
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(membersKey(activeOrganizationId), members);
  }, [members, activeOrganizationId, persistLocal, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(businessesKey(activeOrganizationId), businesses);
  }, [businesses, activeOrganizationId, persistLocal, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(collectionKey(APP_KEYS.posts), posts);
  }, [posts, persistLocal, activeOrganizationId, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(collectionKey(APP_KEYS.comments), comments);
  }, [comments, persistLocal, activeOrganizationId, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(collectionKey(APP_KEYS.reactions), reactions);
  }, [reactions, persistLocal, activeOrganizationId, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(collectionKey(APP_KEYS.requests), requests);
  }, [requests, persistLocal, activeOrganizationId, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(collectionKey(APP_KEYS.referrals), referrals);
  }, [referrals, persistLocal, activeOrganizationId, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(collectionKey(APP_KEYS.events), events);
  }, [events, persistLocal, activeOrganizationId, clientReady]);
  useEffect(() => {
    if (persistLocal && clientReady) saveCollection(collectionKey(APP_KEYS.rsvps), rsvps);
  }, [rsvps, persistLocal, activeOrganizationId, clientReady]);
  useEffect(() => {
    saveValue(APP_KEYS.preferences, preferences);
  }, [preferences]);
  useEffect(() => {
    if (persistLocal && role) saveValue(APP_KEYS.session, { role });
  }, [persistLocal, role]);

  useEffect(() => {
    const activeItem = activeNavRef.current;
    const nav = activeItem?.parentElement;
    if (activeItem && nav) {
      nav.scrollTo({
        left: Math.max(0, activeItem.offsetLeft - (nav.clientWidth - activeItem.clientWidth) / 2),
        behavior: "smooth"
      });
    }
  }, [activeView, role]);

  useEffect(() => {
    window.scrollTo({ top: 0, left: 0, behavior: "auto" });
  }, [activeView, activeOrganizationId]);

  useEffect(() => {
    if (!settingsOpen) return;
    settingsPopoverRef.current?.querySelector<HTMLElement>(focusableSelector)?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setSettingsOpen(false);
      settingsButtonRef.current?.focus();
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [settingsOpen]);

  useEffect(() => {
    for (const [key, value] of Object.entries(demoToolSamples())) {
      if (key === TOOL_KEYS.crm) {
        const existing = loadTool<unknown>(key, null);
        const store = normalizeCrmStore(existing, memberSeed[0].businessId);
        if (!store.workspaces[showcaseMember.businessId]) {
          saveTool(key, { ...store, workspaces: { ...store.workspaces, ...demoCrmStore().workspaces } });
        }
      } else if (loadTool(key, null) === null) saveTool(key, value);
    }
    const location = readAppLocation(window.location.hash);
    selectOrganization(location.community);
    setActiveView(location.view === "admin" && role !== "admin" ? "community" : location.view);
    setClientReady(true);
  }, []);

  useEffect(() => {
    const restoreLocation = () => {
      const location = readAppLocation(window.location.hash);
      selectOrganization(location.community);
      setActiveView(location.view === "admin" && role !== "admin" ? "community" : location.view);
    };
    window.addEventListener("popstate", restoreLocation);
    window.addEventListener("hashchange", restoreLocation);
    return () => {
      window.removeEventListener("popstate", restoreLocation);
      window.removeEventListener("hashchange", restoreLocation);
    };
  }, [role]);

  useEffect(() => {
    const onGaryAction = (event: Event) => {
      const detail = (event as CustomEvent<GaryActionDetail>).detail;
      detail.result = garyActionRef.current?.(detail.name, detail.input);
    };
    window.addEventListener(GARY_ACTION_EVENT, onGaryAction);
    return () => window.removeEventListener(GARY_ACTION_EVENT, onGaryAction);
  }, []);

  useEffect(() => {
    if (!clientReady || !role) return;
    const hash = `#view=${activeView}&community=${activeOrganizationId}`;
    if (window.location.hash !== hash) window.history.pushState(null, "", hash);
  }, [activeView, activeOrganizationId, clientReady, role]);

  useEffect(() => {
    if (!liveServices) {
      setAuthLoading(false);
      return;
    }

    let authSettled = false;
    const authFallback = window.setTimeout(() => {
      if (!authSettled) {
        setAuthLoading(false);
        setLiveNote("Backend connected. Sign in to load live data.");
      }
    }, 3000);

    const stopAuthListener = onAuthStateChanged(liveServices.auth, async (user) => {
      authSettled = true;
      window.clearTimeout(authFallback);
      if (!user) {
        setLiveProfile(null);
        setRole(null);
        setAuthLoading(false);
        return;
      }

      try {
        const profile = await loadOrCreateUserProfile(user, "member");
        if (!profile) return;
        setLiveProfile(profile);
        setRole(profile.role);
        setMembers((records) => [profile, ...records.filter((person) => person.id !== profile.id)]);
        setActiveView("community");
        setLiveNote("Profile loaded. Feed and support requests are live.");
      } catch (error) {
        setLiveNote(error instanceof Error ? error.message : "Unable to load profile.");
      } finally {
        setAuthLoading(false);
      }
    });

    return () => {
      window.clearTimeout(authFallback);
      stopAuthListener();
    };
  }, [liveServices]);

  useEffect(() => {
    if (!liveServices || !role) return;

    const stopPosts = watchPosts(
      (livePosts) => setPosts(livePosts),
      (error) => setLiveNote(`Posts are still using local data: ${error.message}`)
    );
    const stopRequests = watchSupportRequests(
      (liveRequests) => setRequests(liveRequests),
      (error) => setLiveNote(`Support requests are still using local data: ${error.message}`)
    );
    const stopReferrals = watchReferrals(
      (liveReferrals) => setReferrals(liveReferrals),
      (error) => setLiveNote(`Referrals are still using local data: ${error.message}`)
    );
    const stopEvents = watchEvents(
      (liveEvents) => setEvents(liveEvents),
      (error) => setLiveNote(`Events are still using local data: ${error.message}`)
    );
    const stopComments = watchComments(
      (liveComments) => setComments(liveComments),
      (error) => setLiveNote(`Comments are still using local data: ${error.message}`)
    );

    return () => {
      stopPosts?.();
      stopRequests?.();
      stopReferrals?.();
      stopEvents?.();
      stopComments?.();
    };
  }, [liveServices, role]);

  const visibleNav = navItems.filter((item) => !item.adminOnly || role === "admin");
  const primaryNav = primaryNavKeys.flatMap(key => visibleNav.filter(item => item.key === key));
  const moreNav = visibleNav.filter((item) => !primaryNavKeys.includes(item.key));
  // Keep member navigation consistent; management lives in a separate area.
  const adminNavItem = visibleNav.find((item) => item.key === "admin");
  const sidebarNav = primaryNav;
  const mobilePrimaryNav = primaryNav;
  const mobileMoreNav = visibleNav.filter((item) => !mobilePrimaryNav.some((primary) => primary.key === item.key));
  const sidebarMoreNav = moreNav.filter((item) => item.key !== "admin");

  const categories = useMemo(
    () => Array.from(new Set(businesses.map((business) => directoryCategory(business.category)))).sort(),
    [businesses]
  );

  const filteredBusinesses = useMemo(() => {
    return businesses.filter((business) => {
      const haystack = [
        business.name,
        business.category,
        business.description,
        business.servicesOffered,
        business.referralsWanted,
        business.city
      ]
        .join(" ");
      const matchesQuery = matchesSearch(haystack, search);
      const matchesCategory = categoryFilter === "all" || directoryCategory(business.category) === categoryFilter;
      return matchesQuery && matchesCategory;
    });
  }, [businesses, categoryFilter, search]);

  const globalResults = useMemo<GlobalSearchResult[]>(() => {
    if (!globalSearch.trim()) return [];

    const results: GlobalSearchResult[] = [];
    businesses.forEach((business) => {
      const haystack = [business.name, business.category, business.servicesOffered, business.referralsWanted, business.city]
        .join(" ");
      if (matchesSearch(haystack, globalSearch)) {
        results.push({
          id: `business-${business.id}`,
          label: business.name,
          detail: `${business.category} · ${business.city}`,
          view: "directory",
          businessId: business.id
        });
      }
    });

    members.forEach((member) => {
      const business = businessById.get(member.businessId);
      const haystack = [member.name, member.title, member.email, business?.name ?? ""].join(" ");
      if (matchesSearch(haystack, globalSearch)) {
        results.push({
          id: `member-${member.id}`,
          label: member.name,
          detail: `${member.title}${business ? ` · ${business.name}` : ""}`,
          view: "directory",
          businessId: member.businessId
        });
      }
    });

    posts.forEach((post) => {
      const haystack = [post.author, post.category, post.body, post.businessName].join(" ");
      if (matchesSearch(haystack, globalSearch)) {
        results.push({
          id: `post-${post.id}`,
          label: post.category,
          detail: `${post.author}: ${post.body}`,
          view: "community"
        });
      }
    });

    learningModules.forEach((module) => {
      const haystack = [module.title, module.description].join(" ");
      if (matchesSearch(haystack, globalSearch)) {
        results.push({ id: `module-${module.number}`, label: module.title, detail: module.description, view: "learn" });
      }
    });

    requests.forEach((request) => {
      const haystack = [request.title, request.category, request.status, request.detail].join(" ");
      if (matchesSearch(haystack, globalSearch)) {
        results.push({
          id: `request-${request.id}`,
          label: request.title,
          detail: `${request.status}: ${request.detail}`,
          view: "support"
        });
      }
    });

    return results.slice(0, 8);
  }, [businessById, businesses, globalSearch, members, posts, requests]);

  const alerts = useMemo(
    () => [
      {
        id: "support-alert",
        title: "Support queue updated",
        detail: `${requests.filter((request) => !request.status.toLowerCase().startsWith("resolved")).length} requests need attention.`,
        view: "support" as ViewKey
      },
      {
        id: "referral-alert",
        title: "Referrals wanted",
        detail: `${businesses.length} member businesses are open to new referrals.`,
        view: "directory" as ViewKey
      },
      {
        id: "event-alert",
        title: "Breakfast Referral Club",
        detail: "Friday 7:30 AM at B2 Bistro — sample event details for the member demo.",
        view: "community" as ViewKey
      }
    ],
    [businesses.length, requests]
  );

  async function loginAs(nextRole: UserRole) {
    if (!liveServices) {
      setRole(nextRole);
      setActiveView("community");
      return;
    }

    setAuthLoading(true);
    setLiveNote("Opening sign-in...");
    try {
      const credential = await signInForRole(nextRole);
      if (!credential) return;
      const profile = await loadOrCreateUserProfile(credential.user, nextRole);
      if (!profile) return;
      setLiveProfile(profile);
      setRole(profile.role);
      setMembers((records) => [profile, ...records.filter((person) => person.id !== profile.id)]);
      setActiveView("community");
      setLiveNote(`Signed in as ${profile.role}.`);
    } catch (error) {
      setLiveNote(error instanceof Error ? error.message : "Sign-in failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function loginWithEmailPassword(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!liveServices) {
      // Seed mode: validate against the fixed demo accounts. The matched
      // account's role wins (so the admin credential always lands in admin),
      // independent of the Member/Admin toggle.
      const email = loginEmail.trim().toLowerCase();
      const account = DEMO_ACCOUNTS.find(
        (candidate) => candidate.email === email && candidate.password === loginPassword
      );
      if (!account) {
        setLiveNote("Invalid demo credentials.");
        return;
      }
      setRole(account.role);
      setActiveView("community");
      setLoginPassword("");
      return;
    }

    if (!loginEmail.trim() || !loginPassword) {
      setLiveNote("Enter an email and password to sign in.");
      return;
    }

    setAuthLoading(true);
    setLiveNote("Signing in...");
    try {
      const credential = await signInWithEmailPassword(loginEmail.trim(), loginPassword);
      if (!credential) return;
      const profile = await loadOrCreateUserProfile(credential.user, loginRole);
      if (!profile) return;
      setLiveProfile(profile);
      setRole(profile.role);
      setMembers((records) => [profile, ...records.filter((person) => person.id !== profile.id)]);
      setActiveView("community");
      setLoginPassword("");
      setLiveNote(`Signed in as ${profile.role}.`);
    } catch (error) {
      setLiveNote(error instanceof Error ? error.message : "Email sign-in failed.");
    } finally {
      setAuthLoading(false);
    }
  }

  async function signOutCurrentUser() {
    setMemberNotice("");
    if (liveServices) {
      await signOut(liveServices.auth);
      setLiveNote("Signed out.");
    }
    if (dbEnabled && session?.user) {
      await authSignOut({ redirect: false });
    }
    if (persistLocal) clearValue(APP_KEYS.session);
    setRole(null);
    setLiveProfile(null);
  }

  function changeView(view: ViewKey, requestedAdminTab?: AdminTab) {
    setMemberNotice("");
    if (view === "admin" && role !== "admin") {
      setActiveView("community");
      return;
    }
    if (view === "admin") setAdminInitialTab(requestedAdminTab);
    setActiveView(view);
    setGlobalSearchOpen(false);
    setAlertsOpen(false);
    setSettingsOpen(false);
  }

  function openAlert(alert: { id: string; view: ViewKey }) {
    if (alert.id === "support-alert" && role) {
      const destination = supportAlertDestination(role);
      changeView(destination.view, destination.adminTab);
      return;
    }
    changeView(alert.view);
  }

  function openBusiness(business: Business) {
    setActiveBusiness(business);
  }

  function openMemberEditor(member: Member) {
    setActiveMember(member);
    setDraftMember({ ...member });
  }

  async function saveMember() {
    if (!draftMember) return;
    setMembers((records) => records.map((person) => (person.id === draftMember.id ? draftMember : person)));
    if (dbEnabled) void backendActions.persistMember(draftMember);
    if (liveProfile && draftMember.id === liveProfile.id) {
      const updatedProfile = { ...liveProfile, ...draftMember };
      setLiveProfile(updatedProfile);
      await saveUserProfile(updatedProfile);
      setLiveNote("Profile saved.");
    }
    setActiveMember(null);
    setDraftMember(null);
  }

  async function createPost() {
    const body = postDraft.trim();
    if (!body && postAttachments.length === 0) return;

    if (liveServices && liveProfile) {
      try {
        await createLivePost({
          body,
          files: postAttachments.flatMap((attachment) => (attachment.file ? [attachment.file] : [])),
          profile: liveProfile
        });
        setPostDraft("");
        setPostAttachments([]);
        setComposerOpen(false);
        setLiveNote("Post saved.");
      } catch (error) {
        setLiveNote(error instanceof Error ? error.message : "Unable to save this post.");
      }
      return;
    }

    const toneByCategory: Record<string, CommunityPost["tone"]> = {
      Win: "coral",
      Announcement: "violet",
      "The Pitch": "violet",
      Question: "blue",
      Podcast: "green",
      General: "green"
    };
    const newPost: CommunityPost = {
      id: `post-${Date.now()}`,
      author: currentMember?.name ?? "SBRA Member",
      businessName: currentBusiness?.name ?? "",
      timeAgo: "Just now",
      category: postCategory,
      tone: toneByCategory[postCategory] ?? "green",
      body: body || "Shared new files with the community.",
      attachments: postAttachments,
      reactions: 0,
      comments: 0
    };
    setPosts((records) => [newPost, ...records]);
    if (dbEnabled) void backendActions.persistPost(newPost);
    setPostDraft("");
    setPostCategory("General");
    setPostAttachments([]);
    setComposerOpen(false);
  }

  function toggleReaction(postId: string) {
    if (!currentMember) return;
    const memberId = currentMember.id;
    if (liveServices && liveProfile) {
      void toggleLiveReaction(postId, memberId, "celebrate");
      return;
    }
    if (dbEnabled) void backendActions.toggleReaction(postId, memberId);
    setReactions((records) => {
      const existing = records.find(
        (reaction) => reaction.postId === postId && reaction.memberId === memberId && reaction.type === "celebrate"
      );
      if (existing) {
        return records.filter((reaction) => reaction.id !== existing.id);
      }
      return [...records, { id: `rx-${Date.now()}`, postId, memberId, type: "celebrate" }];
    });
  }

  function toggleCommentThread(postId: string) {
    setOpenComments((open) => (open.includes(postId) ? open.filter((id) => id !== postId) : [...open, postId]));
  }

  function addComment(postId: string) {
    if (!currentMember) return;
    const body = (commentDrafts[postId] ?? "").trim();
    if (!body) return;
    const authorName = currentMember.name;
    if (liveServices && liveProfile) {
      void createLiveComment({ postId, authorId: currentMember.id, authorName, body });
    } else {
      const newComment: Comment = {
        id: `cmt-${Date.now()}`,
        postId,
        authorId: currentMember.id,
        authorName,
        body,
        createdAt: Date.now()
      };
      setComments((records) => [...records, newComment]);
      if (dbEnabled) void backendActions.persistComment(newComment);
    }
    setCommentDrafts((drafts) => ({ ...drafts, [postId]: "" }));
  }

  function addPostFiles(fileList: FileList | null) {
    if (!fileList) return;
    const nextFiles = Array.from(fileList).map<DraftPostAttachment>((file, index) => ({
      id: `attachment-${Date.now()}-${index}`,
      name: file.name,
      kind: file.type.startsWith("image/") ? "image" : "file",
      url: file.type.startsWith("image/") ? URL.createObjectURL(file) : undefined,
      contentType: file.type,
      size: file.size,
      file
    }));
    setPostAttachments((records) => [...records, ...nextFiles]);
  }

  function removePostAttachment(id: string) {
    setPostAttachments((records) => records.filter((attachment) => attachment.id !== id));
  }

  async function createSupportRequest() {
    const detail = supportDetail.trim();
    if (!detail) return;

    if (liveServices && liveProfile) {
      try {
        await createLiveSupportRequest({ category: supportCategory, detail, profile: liveProfile });
        setSupportDetail("");
        setLiveNote("Support request saved.");
      } catch (error) {
        setLiveNote(error instanceof Error ? error.message : "Unable to save this support request.");
      }
      return;
    }

    const newRequest: SupportRequest = {
      id: `request-${Date.now()}`,
      title: supportCategory,
      category: supportCategory,
      status: "New request",
      detail
    };
    setRequests((records) => [newRequest, ...records]);
    setSupportDetail("");
  }

  function openReferralComposer() {
    setEditingReferralId(null);
    setReferralDraft(emptyReferralDraft);
    setReferralComposerOpen(true);
  }

  function openReferralForBusiness(business: Business) {
    setEditingReferralId(null);
    if (!currentMember || business.id === currentMember.businessId) return;
    const recipient = eligibleReferralMembers(membersByBusiness.get(business.id) ?? [], currentMember.id)[0];
    if (!recipient) return;
    setActiveBusiness(null);
    setReferralDraft({ ...emptyReferralDraft, kind: "lead", receiverId: recipient.id });
    setReferralComposerOpen(true);
  }

  function editReferral(referral: Referral) {
    if (referral.giverId !== currentMember?.id || referral.status !== "sent") return;
    setEditingReferralId(referral.id);
    setReferralDraft({ kind: referral.kind, receiverId: referral.receiverId, introducedMemberId: referral.introducedMemberId ?? "", prospectName: referral.prospectName ?? "", prospectContact: referral.prospectContact ?? "", need: referral.need });
    setReferralComposerOpen(true);
  }

  async function submitReferral() {
    if (!currentMember) return;
    const draft = referralDraft;
    if (!draft.receiverId || !draft.need.trim()) return;
    if (draft.kind === "lead" && !hasLeadContact(draft.prospectName, draft.prospectContact)) return;
    if (draft.kind === "intro" && !draft.introducedMemberId) return;
    const eligibleIds = new Set(eligibleReferralMembers(members, currentMember.id).map((member) => member.id));
    if (!eligibleIds.has(draft.receiverId)) return;
    if (draft.kind === "intro" && (!eligibleIds.has(draft.introducedMemberId) || draft.introducedMemberId === draft.receiverId)) return;

    const base = {
      kind: draft.kind,
      giverId: currentMember.id,
      receiverId: draft.receiverId,
      need: draft.need.trim(),
      ...(draft.kind === "intro"
        ? { introducedMemberId: draft.introducedMemberId }
        : { prospectName: draft.prospectName.trim(), prospectContact: draft.prospectContact.trim() })
    };

    if (editingReferralId) {
      const existing = referrals.find((referral) => referral.id === editingReferralId);
      if (!existing || existing.giverId !== currentMember.id || existing.status !== "sent") return;
      const saved = await patchReferral(editingReferralId, { need: base.need, prospectName: draft.prospectName.trim(), prospectContact: draft.prospectContact.trim() });
      if (!saved) return;
      setReferralComposerOpen(false);
      setMemberNotice("Referral details updated.");
      return;
    }
    if (liveServices && liveProfile) {
      try {
        await createLiveReferral(base);
        setReferralComposerOpen(false);
        setLiveNote("Referral sent.");
      } catch (error) {
        setLiveNote(error instanceof Error ? error.message : "Unable to send this referral.");
      }
      return;
    }

    const newReferral: Referral = {
      id: `ref-${Date.now()}`,
      status: "sent",
      createdAt: Date.now(),
      ...base
    };
    setReferrals((records) => [newReferral, ...records]);
    setMemberNotice("Referral saved in this demo. Find it under Referrals → Sent to review or edit the details.");
    if (dbEnabled) void backendActions.insertReferral(newReferral);
    setReferralComposerOpen(false);
  }

  async function patchReferral(id: string, changes: Partial<Referral>) {
    if (liveServices && liveProfile) {
      try {
        await updateLiveReferral(id, changes);
        return true;
      } catch (error) {
        setLiveNote(error instanceof Error ? error.message : "Unable to update this referral.");
        return false;
      }
    }
    setReferrals((records) => records.map((referral) => (referral.id === id ? { ...referral, ...changes } : referral)));
    if (dbEnabled) void backendActions.updateReferral(id, changes);
    return true;
  }

  function markReferralWon(referral: Referral) {
    void patchReferral(referral.id, {
      status: "won",
      closedAt: Date.now()
    });
  }

  function markReferralNotWon(referral: Referral) {
    void patchReferral(referral.id, { status: "not_won", closedAt: Date.now() });
  }

  function setEventRsvp(eventId: string, status: RsvpStatus) {
    if (!currentMember) return;
    const memberId = currentMember.id;
    if (liveServices && liveProfile) {
      void setLiveRsvp(eventId, memberId, status);
      return;
    }
    setRsvps((records) => {
      const existing = records.find((rsvp) => rsvp.eventId === eventId && rsvp.memberId === memberId);
      if (existing) {
        return records.map((rsvp) =>
          rsvp.eventId === eventId && rsvp.memberId === memberId
            ? { ...rsvp, status, respondedAt: Date.now(), checkedIn: status === "going" ? rsvp.checkedIn : false }
            : rsvp
        );
      }
      return [...records, { eventId, memberId, status, checkedIn: false, respondedAt: Date.now() }];
    });
    if (dbEnabled) void backendActions.setRsvp(eventId, memberId, status);
  }

  function toggleCheckIn(eventId: string) {
    if (!currentMember) return;
    const memberId = currentMember.id;
    const existing = rsvps.find((rsvp) => rsvp.eventId === eventId && rsvp.memberId === memberId);
    const nextChecked = !(existing?.checkedIn ?? false);
    if (liveServices && liveProfile) {
      void setLiveCheckIn(eventId, memberId, nextChecked);
      return;
    }
    setRsvps((records) => {
      if (!existing) {
        return [...records, { eventId, memberId, status: "going", checkedIn: true, respondedAt: Date.now() }];
      }
      return records.map((rsvp) =>
        rsvp.eventId === eventId && rsvp.memberId === memberId
          ? { ...rsvp, checkedIn: nextChecked, status: "going" }
          : rsvp
      );
    });
    if (dbEnabled) void backendActions.setCheckIn(eventId, memberId, nextChecked);
  }

  async function submitEvent() {
    if (!currentMember) return;
    const draft = eventDraft;
    if (!draft.title.trim() || !draft.startsAt || !draft.venueName.trim()) return;

    const capacityError = validateEventCapacity(draft.capacity ? Number(draft.capacity) : undefined);
    if (capacityError) { setMemberNotice(capacityError); return; }
    const startsAt = new Date(draft.startsAt).getTime();
    const base = {
      title: draft.title.trim(),
      type: draft.type,
      description: draft.description.trim(),
      startsAt,
      recurrence: "none" as const,
      venueName: draft.venueName.trim(),
      venueAddress: draft.venueAddress.trim(),
      hostMemberId: currentMember.id,
      cost: Number(draft.cost) || 0,
      capacity: draft.capacity ? Number(draft.capacity) : undefined,
      createdById: currentMember.id
    };

    if (liveServices && liveProfile) {
      try {
        await createLiveEvent(base);
        setEventComposerOpen(false);
        setLiveNote("Event created.");
      } catch (error) {
        setLiveNote(error instanceof Error ? error.message : "Unable to create this event.");
      }
      return;
    }

    const newEvent: CommunityEvent = { id: `evt-${Date.now()}`, ...base };
    setEvents((records) => [newEvent, ...records]);
    // creator auto-RSVPs as going
    const creatorRsvp: Rsvp = {
      eventId: newEvent.id,
      memberId: currentMember.id,
      status: "going",
      checkedIn: false,
      respondedAt: Date.now()
    };
    setRsvps((records) => [...records, creatorRsvp]);
    if (dbEnabled) {
      void backendActions.persistEvent(newEvent);
      void backendActions.setRsvp(newEvent.id, currentMember.id, "going");
    }
    setEventComposerOpen(false);
    setEventDraft(emptyEventDraft);
  }

  function openEventComposer() {
    setEventDraft(emptyEventDraft);
    setEventComposerOpen(true);
  }

  function finishOnboarding() {
    const draft = onboardingDraft;
    if (!draft.name.trim() || !draft.email.trim()) return;
    if (draft.mode === "create" && !draft.businessName.trim()) return;
    if (draft.mode === "join" && !draft.joinBusinessId) return;

    const memberId = `member-${Date.now()}`;
    let businessId: string;
    let newBusiness: Business | null = null;

    if (draft.mode === "create") {
      businessId = `biz-${slugify(draft.businessName)}-${Date.now()}`;
      newBusiness = {
        id: businessId,
        name: draft.businessName.trim(),
        category: draft.category.trim() || "Uncategorized",
        description: "",
        servicesOffered: draft.servicesOffered.trim(),
        referralsWanted: draft.referralsWanted.trim(),
        website: "",
        address: "",
        city: draft.city.trim(),
        tier: "solo"
      };
    } else {
      businessId = draft.joinBusinessId;
    }

    const newMember: Member = {
      id: memberId,
      businessId,
      name: draft.name.trim(),
      title: draft.title.trim() || (draft.mode === "create" ? "Owner" : "Team member"),
      email: draft.email.trim(),
      phone: draft.phone.trim(),
      bio: draft.bio.trim(),
      isOwner: draft.mode === "create",
      role: "member"
    };

    if (newBusiness) setBusinesses((records) => [newBusiness as Business, ...records]);
    setMembers((records) => [newMember, ...records]);
    setLiveProfile({ ...newMember, uid: memberId, role: "member" });
    setRole("member");
    setActiveView("community");
    setOnboardingOpen(false);
    setOnboardingDraft(emptyOnboardingDraft);

    if (dbEnabled) {
      if (newBusiness) void backendActions.insertBusinessWithOwner(newBusiness, newMember);
      else void backendActions.insertMember(newMember);
    }
  }

  function openSearchResult(result: GlobalSearchResult) {
    setActiveView(result.view);
    setGlobalSearchOpen(false);
    setAlertsOpen(false);
    setSettingsOpen(false);
    setGlobalSearch("");
    if (result.businessId) {
      const business = businessById.get(result.businessId);
      if (business) openBusiness(business);
    }
  }

  async function handleImport(file: File | undefined) {
    if (!file || role !== "admin") return;

    try {
      const imported = await parseRosterFile(file);
      setBusinesses((records) => [...imported.map((row) => row.business), ...records]);
      setMembers((records) => [...imported.map((row) => row.member), ...records]);
      if (dbEnabled) void backendActions.persistImportedMembers(imported);
      setImportNote(`Imported ${imported.length} member${imported.length === 1 ? "" : "s"} from ${file.name}.`);
      setActiveView("directory");
    } catch (error) {
      setImportNote(error instanceof Error ? error.message : "Unable to import this roster.");
    }
  }

  const roleLabel = role === "admin" ? "Admin" : "Member";

  function selectNav(view: ViewKey) {
    changeView(view);
    setMoreOpen(false);
  }

  // Jump straight into a specific tool from a home-page quick link.
  function openToolFromHome(toolId: string) {
    setPendingToolId(toolId);
    selectNav("tools");
  }

  function selectOrganization(organizationId: string) {
    setMemberNotice("");
    const latino = organizationId === "berks-latino-chamber";
    const demo = nationwideSeed(organizationId);
    const seedBusinesses = demo?.businesses ?? (latino ? latinoBusinessSeed : businessSeed);
    const seedMembers = demo?.members ?? (latino ? latinoMemberSeed : memberSeed);
    setActiveOrganizationId(organizationId);
    setPosts(persistLocal ? loadCollection(collectionKey(APP_KEYS.posts, organizationId), demo?.posts ?? communityPosts) : demo?.posts ?? communityPosts);
    setComments(persistLocal ? loadCollection(collectionKey(APP_KEYS.comments, organizationId), demo?.comments ?? commentSeed) : demo?.comments ?? commentSeed);
    setReactions(persistLocal ? loadCollection(collectionKey(APP_KEYS.reactions, organizationId), demo?.reactions ?? reactionSeed) : demo?.reactions ?? reactionSeed);
    setRequests(persistLocal ? loadCollection(collectionKey(APP_KEYS.requests, organizationId), demo?.requests ?? supportRequests) : demo?.requests ?? supportRequests);
    setReferrals(persistLocal ? loadCollection(collectionKey(APP_KEYS.referrals, organizationId), demo?.referrals ?? referralSeed) : demo?.referrals ?? referralSeed);
    setEvents(persistLocal ? loadCollection(collectionKey(APP_KEYS.events, organizationId), demo?.events ?? eventSeed) : demo?.events ?? eventSeed);
    setRsvps(persistLocal ? loadCollection(collectionKey(APP_KEYS.rsvps, organizationId), demo?.rsvps ?? rsvpSeed) : demo?.rsvps ?? rsvpSeed);
    // Restore this org's locally persisted roster (admin edits) if present.
    setBusinesses(persistLocal ? loadCollection(businessesKey(organizationId), seedBusinesses).map(repairDirectoryBusiness) : seedBusinesses);
    setMembers(persistLocal ? loadCollection(membersKey(organizationId), seedMembers) : seedMembers);
    setActiveView(current => current === "explore" ? "community" : current);
    setSearch("");
    setCategoryFilter("all");
    setActiveBusiness(null);
    setActiveMember(null);
    setComposerOpen(false);
    setEventComposerOpen(false);
    setReferralComposerOpen(false);
    setOpenComments([]);
    setMoreOpen(false);
    setAlertsOpen(false);
    setSettingsOpen(false);
    setGlobalSearchOpen(false);
  }

  // Wipe locally persisted edits and restore the seed data (admin escape hatch).
  function resetDemoData() {
    clearAppData(communityOrganizations.map((organization) => organization.id));
    const latino = activeOrganizationId === "berks-latino-chamber";
    const demo = nationwideSeed(activeOrganizationId);
    setBusinesses(demo?.businesses ?? (latino ? latinoBusinessSeed : businessSeed));
    setMembers(demo?.members ?? (latino ? latinoMemberSeed : memberSeed));
    setPosts(demo?.posts ?? communityPosts);
    setComments(demo?.comments ?? commentSeed);
    setReactions(demo?.reactions ?? reactionSeed);
    setRequests(demo?.requests ?? supportRequests);
    setReferrals(demo?.referrals ?? referralSeed);
    setEvents(demo?.events ?? eventSeed);
    setRsvps(demo?.rsvps ?? rsvpSeed);
    setPreferences(defaultDisplayPreferences);
    setRole(null);
    setLiveProfile(null);
    setAdminNote("Demo data reset to the original seed.");
  }

  // Ask Gary carries out app actions through this handler (see components/gary).
  garyActionRef.current = (name, input) => {
    if (name === "__context") {
      const now = Date.now();
      const myBusiness = currentMember ? businesses.find((b) => b.id === currentMember.businessId) : undefined;
      const received = currentMember ? referrals.filter((r) => r.receiverId === currentMember.id) : [];
      const sent = currentMember ? referrals.filter((r) => r.giverId === currentMember.id) : [];
      return JSON.stringify({
        signedIn: Boolean(role),
        role,
        screen: activeView,
        community: activeOrganization.name,
        member: role && currentMember ? {
          name: currentMember.name,
          title: currentMember.title,
          business: myBusiness ? { id: myBusiness.id, name: myBusiness.name, category: myBusiness.category, services: myBusiness.servicesOffered, referralsWanted: myBusiness.referralsWanted, hasMemberOffer: Boolean(myBusiness.memberOffer) } : null
        } : null,
        referrals: role ? {
          receivedAwaitingUpdate: received.filter((r) => r.status === "sent").length,
          received: received.length,
          sent: sent.length,
          won: sent.filter((r) => r.status === "won").length,
          points: sent.reduce((n, r) => n + referralPointsForStatus(r.status), 0)
        } : null,
        upcomingEvents: events
          .filter((e) => e.status !== "canceled" && (e.endsAt ?? e.startsAt) >= now)
          .sort((a, b) => a.startsAt - b.startsAt)
          .slice(0, 5)
          .map((e) => ({
            id: e.id,
            title: e.title,
            starts: new Date(e.startsAt).toLocaleString("en-US", { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }),
            venue: e.venueName,
            cost: e.cost ? `$${e.cost}` : "Free",
            myRsvp: rsvps.find((r) => r.eventId === e.id && r.memberId === currentMember?.id)?.status ?? null
          })),
        memberOffers: businesses.filter((b) => b.memberOffer).length,
        directorySize: businesses.length
      });
    }
    if (!role) return "The member isn't signed in yet. The sign-in screen is open; once they sign in you can help them from there.";
    const businessById = (id: unknown) => businesses.find((b) => b.id === id);
    switch (name) {
      case "navigate": {
        const target = String(input.view) as ViewKey;
        selectNav(target);
        return `Opened ${viewTitles[target] ?? target}.`;
      }
      case "search_directory": {
        const query = String(input.query ?? "");
        const matches = businesses
          .filter((b) => matchesSearch(`${b.name} ${b.category} ${b.servicesOffered} ${b.referralsWanted} ${b.description} ${b.city}`, query))
          .slice(0, 8)
          .map((b) => ({ id: b.id, name: b.name, category: b.category, services: b.servicesOffered, referralsWanted: b.referralsWanted, memberOffer: b.memberOffer ?? null, contacts: (membersByBusiness.get(b.id) ?? []).map((m) => m.name) }));
        return matches.length ? JSON.stringify(matches) : "No businesses matched. Try a broader term.";
      }
      case "open_business": {
        const business = businessById(input.business_id);
        if (!business) return "No business with that id. Search the directory first.";
        openBusiness(business);
        return `Opened ${business.name}'s profile.`;
      }
      case "start_referral": {
        if (input.business_id) {
          const business = businessById(input.business_id);
          if (!business) return "No business with that id. Search the directory first.";
          if (business.id === currentMember?.businessId) return "That's the member's own business; they can't refer to themselves.";
          openReferralForBusiness(business);
          return `Opened a referral draft to ${business.name}. The member reviews and sends it.`;
        }
        openReferralComposer();
        return "Opened a blank referral form.";
      }
      case "draft_post": {
        const category = (postCategories as readonly string[]).includes(String(input.category)) ? String(input.category) : "General";
        changeView("community");
        setPostCategory(category);
        setPostDraft(String(input.text ?? ""));
        setComposerOpen(true);
        return "Opened the post composer with the draft. The member reviews and posts it.";
      }
      case "rsvp_event": {
        const event = events.find((e) => e.id === input.event_id);
        if (!event) return "No event with that id.";
        setEventRsvp(event.id, input.status as RsvpStatus);
        return `RSVP for ${event.title} set to ${String(input.status)}.`;
      }
      case "open_tool": {
        openToolFromHome(String(input.tool_id));
        return "Opened the tool.";
      }
      default:
        return `Unknown action ${name}.`;
    }
  };

  if (!clientReady || authLoading) {
    return (
      <main className="login-screen">
        <section className="glass-panel login-card">
          <h1 className="login-brand-lockup chrome">
            <SbraMark />
            <span>SBRA</span>
          </h1>
          <h2 className="login-heading">Your chamber. A wider business network.</h2>
          <div className="login-network"><span>Founding network</span><LogoBlock large /></div>
          <p className="login-copy">Loading your community...</p>
        </section>
      </main>
    );
  }

  if (!role) {
    return (
      <main className="login-screen">
        {dbEnabled && <SessionBridge onSession={setSession} />}
        <section className="glass-panel login-card">
          <h1 className="login-brand-lockup chrome">
            <SbraMark />
            <span>SBRA</span>
          </h1>
          <h2 className="login-heading">Your chamber. A wider business network.</h2>
          <p className="login-copy">{liveNote}</p>
          <div className="login-form">
            <div className="role-toggle" role="group" aria-label="Choose sign-in role">
              <button type="button" className={loginRole === "member" ? "active" : ""} aria-pressed={loginRole === "member"} onClick={() => setLoginRole("member")}>
                Member
              </button>
              <button type="button" className={loginRole === "admin" ? "active" : ""} aria-pressed={loginRole === "admin"} onClick={() => setLoginRole("admin")}>
                Admin
              </button>
            </div>
            {backendEnabled ? (
              <form className="login-form nested" onSubmit={(event) => void loginWithEmailPassword(event)}>
                <input
                  aria-label="Email"
                  autoComplete="email"
                  inputMode="email"
                  placeholder="Email"
                  type="email"
                  value={loginEmail}
                  onChange={(event) => setLoginEmail(event.target.value)}
                />
                <input
                  aria-label="Password"
                  autoComplete="current-password"
                  placeholder="Password"
                  type="password"
                  value={loginPassword}
                  onChange={(event) => setLoginPassword(event.target.value)}
                />
                <button className="primary-button" type="submit">
                  Sign In
                </button>
              </form>
            ) : dbEnabled ? (
              <button className="primary-button" type="button" onClick={() => void authSignIn("google")}>
                Continue with Google
              </button>
            ) : (
              <button
                className="primary-button"
                type="button"
                onClick={() => {
                  setRole(loginRole);
                  const requested = window.location.hash ? readAppLocation(window.location.hash).view : loginRole === "admin" ? "admin" : "community";
                  setActiveView(requested === "admin" && loginRole !== "admin" ? "community" : requested);
                }}
              >
                Enter {loginRole === "admin" ? "admin" : "member"} demo
              </button>
            )}
          </div>
          {backendEnabled && (
            <div className="login-actions compact">
              <button className="secondary-button" onClick={() => void loginAs(loginRole)}>
                Continue with Google
              </button>
            </div>
          )}
          <p className="login-signup">
            New to {activeOrganization.shortName}?{" "}
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setOnboardingDraft(emptyOnboardingDraft);
                setOnboardingOpen(true);
              }}
            >
              Create your member profile
            </button>
          </p>
          <LoginIntroduction />
          <div className="login-network"><span>Founding network</span><LogoBlock large /></div>
        </section>
        {onboardingOpen && (
          <OnboardingWizard
            draft={onboardingDraft}
            businesses={businesses}
            onChange={setOnboardingDraft}
            onClose={() => setOnboardingOpen(false)}
            onFinish={finishOnboarding}
          />
        )}
      </main>
    );
  }

  return (
    <div className="app-shell" data-community={activeOrganizationId}>
      {dbEnabled && <SessionBridge onSession={setSession} />}
      <aside className="glass-panel sidebar">
        <div className="brand">
          {activeView === "explore" ? <span className="collab-wordmark">C</span> : activeOrganization.logo ? (
            <div className="brand-logo organization-logo">
              <img src={activeOrganization.logo} alt={activeOrganization.name} />
            </div>
          ) : <LogoBlock />}
          <div>
            <h1>{activeView === "explore" ? "Collab" : activeOrganization.shortName}</h1>
            <small>{activeView === "explore" ? "Independent communities. Shared connections." : "Connected through Collab"}</small>
          </div>
        </div>

        <CommunitySwitcher communities={communityOrganizations.filter(item => item.status === "active")} value={activeView === "explore" ? "network" : activeOrganizationId} onChange={id => id === "network" ? selectNav("explore") : selectOrganization(id)} />
        <small>{activeView === "explore" ? "Discover participating organizations" : activeOrganization.name}</small>

        <nav className="nav-list" aria-label="Primary">
          {sidebarNav.map((item) => (
            <NavButton key={item.key} item={item} active={activeView === item.key} onClick={() => selectNav(item.key)} />
          ))}
          {<button className={moreOpen || sidebarMoreNav.some((item) => item.key === activeView) ? "nav-item active" : "nav-item"} onClick={() => setMoreOpen((open) => !open)} aria-expanded={moreOpen}>
            <span className="nav-icon">•••</span><span>More</span>
          </button>}
          {moreOpen && <div className="more-menu">{sidebarMoreNav.map((item) => <NavButton key={item.key} item={item} active={activeView === item.key} onClick={() => selectNav(item.key)} />)}</div>}
        </nav>
        {adminNavItem && !brand.directoryOnly && <nav className="nav-list community-management" aria-label="Community management"><NavButton item={adminNavItem} active={activeView === "admin"} onClick={() => selectNav("admin")} /></nav>}

        <section className="theme-card">
          <p className="section-label">{brand.spanish ? "Sesión activa" : "Signed in"}</p>
          <div className="role-grid compact">
            <div>
              <strong>{brand.spanish ? (role === "admin" ? "Administrador" : "Miembro") : roleLabel}</strong>
              <span>
                {liveProfile?.email ||
                  (role === "admin" ? "Reports, import, moderation" : currentBusiness?.name || "Member")}
              </span>
            </div>
          </div>
          <div className="live-note">{brand.spanish ? "Directorio público de miembros de la Cámara Latina." : liveNote}</div>
          <button className="secondary-button logout-button" onClick={() => void signOutCurrentUser()}>
            <span className="button-icon">O</span>
            {brand.spanish ? "Cerrar sesión" : "Sign out"}
          </button>
        </section>
      </aside>

      <main className="main-panel">
        <header className="glass-panel topbar">
          <div>
            <p className="eyebrow">{activeView === "explore" ? "Collab · Independent communities, shared connections" : brand.spanish ? `${activeOrganization.shortName} · Bienvenido` : `${activeOrganization.shortName} · Welcome back, ${currentMember?.name.split(" ")[0] || "there"}`}</p>
            <h2>{brand.spanish && activeView === "directory" ? "Directorio de miembros" : viewTitles[activeView]}</h2>
          </div>
          <div className="top-actions">
            <span className="session-pill">{brand.spanish ? (role === "admin" ? "Administrador" : "Miembro") : roleLabel}</span>
            <button
              className={globalSearchOpen ? "icon-button active" : "icon-button"}
              aria-label={brand.spanish ? "Buscar" : "Search"}
              onClick={() => {
                setGlobalSearchOpen((open) => !open);
                setAlertsOpen(false);
              }}
            >
              {brand.spanish ? "Buscar" : "Search"}
            </button>
            {!brand.directoryOnly && <button
              className={alertsOpen ? "icon-button active" : "icon-button"}
              aria-label="Notifications"
              onClick={() => {
                setAlertsOpen((open) => !open);
                setGlobalSearchOpen(false);
              }}
            >
              <UtilityIcon icon="bell" />
            </button>}
            {!brand.directoryOnly && <button
              ref={settingsButtonRef}
              className={settingsOpen ? "icon-button active" : "icon-button"}
              aria-label="Settings"
              aria-expanded={settingsOpen}
              aria-controls="settings-popover"
              onClick={() => {
                setSettingsOpen((open) => !open);
                setAlertsOpen(false);
                setGlobalSearchOpen(false);
              }}
            >
              <UtilityIcon icon="settings" />
            </button>}
            {!brand.directoryOnly && activeView === "community" && <button className="primary-button" onClick={() => setComposerOpen(true)}>
              <span className="button-icon">+</span>
              New Post
            </button>}
          </div>
          {globalSearchOpen && (
            <div className="top-popover search-popover">
              <input
                aria-label={brand.spanish ? "Buscar en el directorio" : "Search this community"}
                autoFocus
                placeholder={brand.spanish ? "Buscar negocios, miembros o servicios..." : "Search businesses, members, posts, support..."}
                value={globalSearch}
                onChange={(event) => setGlobalSearch(event.target.value)}
              />
              <div className="popover-list">
                {globalResults.map((result) => (
                  <button key={result.id} onClick={() => openSearchResult(result)}>
                    <strong>{result.label}</strong>
                    <span>{result.detail}</span>
                  </button>
                ))}
                {globalSearch.trim() && globalResults.length === 0 && <p>{brand.spanish ? "No hay resultados." : "No matches yet."}</p>}
                {!globalSearch.trim() && <p>{brand.spanish ? "Busca un negocio, miembro o servicio." : "Try a business, member, service, support topic, or module."}</p>}
              </div>
            </div>
          )}
          {!brand.directoryOnly && alertsOpen && (
            <div className="top-popover alerts-popover">
              <p className="section-label">Notifications</p>
              <div className="popover-list">
                {alerts.map((alert) => (
                  <button key={alert.id} onClick={() => openAlert(alert)}>
                    <strong>{alert.title}</strong>
                    <span>{alert.detail}</span>
                  </button>
                ))}
              </div>
            </div>
          )}
          {!brand.directoryOnly && settingsOpen && (
            <div ref={settingsPopoverRef} id="settings-popover" className="top-popover settings-popover" role="region" aria-label="Settings">
              <p className="section-label">Settings</p>
              <div className="settings-list">
                <label>
                  <span>Community digest</span>
                  <input type="checkbox" checked={preferences.communityDigest} onChange={(event) => setPreferences((current) => ({ ...current, communityDigest: event.target.checked }))} />
                </label>
                <label>
                  <span>Referral alerts</span>
                  <input type="checkbox" checked={preferences.referralAlerts} onChange={(event) => setPreferences((current) => ({ ...current, referralAlerts: event.target.checked }))} />
                </label>
                <label>
                  <span>Compact directory cards</span>
                  <input type="checkbox" checked={preferences.compactDirectoryCards} onChange={(event) => setPreferences((current) => ({ ...current, compactDirectoryCards: event.target.checked }))} />
                </label>
              </div>
            </div>
          )}
        </header>

        {activeView === "community" && <section className="glass-panel nationwide-demo-banner" aria-label="Nationwide demo">
          <div><strong>Nationwide showcase · fictional activity</strong><p>{nationalDemo ? `${nationalDemo.name} · ${nationalDemo.city}. Browse local activity, RSVP, or try the business tools as a sample member.` : "Explore 10 fictional networks with local businesses, events, referrals, and ready-to-use tool examples."}</p></div>
          <button className="secondary-button" onClick={() => { selectOrganization("demo-boston"); setActiveView("community"); }}>Start demo tour</button>
          <button className="secondary-button" onClick={() => selectNav("explore")}>Explore networks</button>
          <button className="secondary-button" onClick={() => { if (!nationalDemo) selectOrganization("demo-boston"); selectNav("tools"); }}>Try business tools</button>
        </section>}
        {brand.directoryOnly && <label className="directory-language">Language / Idioma
          <select aria-label="Language / Idioma" value={brand.spanish ? "es" : "en"} onChange={(event) => setPreferences((current) => ({ ...current, directoryLanguage: event.target.value === "es" ? "es" : "en" }))}>
            <option value="en">English</option><option value="es">Español</option>
          </select>
        </label>}
        {memberNotice && <div className="glass-panel member-notice" role="status">{memberNotice}<button className="link-button" onClick={() => setMemberNotice("")}>Dismiss</button></div>}

        {brand.directoryOnly && activeView !== "explore" && (
          <section className="glass-panel scoped-access-note" aria-label={brand.spanish ? "Acceso de la comunidad" : "Community access"}>
            <div>
              <strong>{activeOrganization.name}</strong>
              <p>{brand.spanish ? "Esta comunidad tiene un directorio de demostración. Las demás funciones aún no están habilitadas aquí." : "This community has a demo directory. Its other features have not been enabled yet."}</p>
            </div>
            <button type="button" className="secondary-button" onClick={() => selectNav("directory")}>{brand.spanish ? "Ver directorio" : "View directory"}</button>
          </section>
        )}

        {!brand.directoryOnly && !nationalDemo && activeView !== "explore" && <AdBanner ads={mockAds} spanish={brand.spanish} />}
        {activeView === "explore" && <NetworkExplorer demo memberIds={communityOrganizations.map(item => item.id)} onOpen={selectOrganization} />}
        {activeView === "opportunities" && !brand.directoryOnly && <section className="glass-panel opportunity-board"><p className="eyebrow">{activeOrganization.shortName} · Member offers</p><h3>Opportunities in your community</h3><p>Find an offer from a member business or ask your community for help.</p><button className="primary-button" onClick={() => { setPostCategory("Question"); setComposerOpen(true); selectNav("community"); }}>Ask the community</button><div className="opportunity-grid">{businesses.filter(business => business.memberOffer).map(business => <article key={business.id}><small>{activeOrganization.shortName} · Member offer</small><h3>{business.name}</h3><p>{business.memberOffer}</p><button className="secondary-button" onClick={() => openBusiness(business)}>View business</button></article>)}</div>{!businesses.some(business => business.memberOffer) && <p>No member offers yet.</p>}</section>}

        {!brand.directoryOnly && activeView === "community" && (
          <CommunityView
            events={events}
            onViewReferrals={() => selectNav("referrals")}
            posts={feedPosts}
            referrals={referrals}
            memberById={memberById}
            businessById={businessById}
            reactions={reactions}
            comments={comments}
            currentMemberId={currentMember?.id ?? ""}
            openComments={openComments}
            commentDrafts={commentDrafts}
            authorInitials={currentMember ? initials(currentMember.name) : "SB"}
            composerOpen={composerOpen}
            postDraft={postDraft}
            postCategory={postCategory}
            attachments={postAttachments}
            onOpenComposer={() => setComposerOpen(true)}
            onPostDraft={setPostDraft}
            onPostCategory={setPostCategory}
            onAddFiles={addPostFiles}
            onRemoveAttachment={removePostAttachment}
            onCreatePost={createPost}
            onToggleReaction={toggleReaction}
            onToggleCommentThread={toggleCommentThread}
            onCommentDraft={(postId, value) => setCommentDrafts((drafts) => ({ ...drafts, [postId]: value }))}
            onAddComment={addComment}
            onCancelPost={() => {
              setComposerOpen(false);
              setPostDraft("");
              setPostAttachments([]);
            }}
            onFindMember={() => selectNav("directory")}
            onGiveReferral={openReferralComposer}
            onViewEvents={() => selectNav("events")}
          />
        )}
        {!brand.directoryOnly && activeView === "community" && (
          <section className="glass-panel home-tools" aria-labelledby="home-tools-title">
            <div className="home-tools-head">
              <div>
                <p className="section-label">{brand.spanish ? "Herramientas" : "Business tools"}</p>
                <h3 id="home-tools-title">{brand.spanish ? "Todas tus herramientas, un clic" : "Useful tools"}</h3>
              </div>
              <button className="link-button" onClick={() => selectNav("tools")}>
                {brand.spanish ? "Abrir centro de herramientas →" : "Open Tools hub →"}
              </button>
            </div>
            <div className="home-tools-row">
              {allTools.filter((tool) => ["networking-crm", "invoice-quote", "pricing-margin"].includes(tool.id)).map((tool) => (
                <button
                  key={tool.id}
                  className="home-tool-link"
                  onClick={() => openToolFromHome(tool.id)}
                  title={tool.description}
                >
                  <span className="home-tool-icon" aria-hidden="true"><NavIcon icon="tools" /></span>
                  <span className="home-tool-text">
                    <strong>{tool.name}</strong>
                    <small>{tool.tagline}</small>
                  </span>
                </button>
              ))}
            </div>
          </section>
        )}
        {activeView === "directory" && (
          <DirectoryView
            businesses={filteredBusinesses}
            membersByBusiness={membersByBusiness}
            categories={categories}
            categoryFilter={categoryFilter}
            search={search}
            onCategoryFilter={setCategoryFilter}
            onSearch={setSearch}
            onOpenBusiness={openBusiness}
            spanish={brand.spanish}
            allowOffers={!brand.directoryOnly}
            compact={preferences.compactDirectoryCards}
          />
        )}
        {!brand.directoryOnly && activeView === "referrals" && (
          <ReferralsView
            referrals={referrals}
            memberById={memberById}
            businessById={businessById}
            currentMemberId={currentMember?.id ?? ""}
            onGive={openReferralComposer}
            onEdit={editReferral}
            onMarkWon={markReferralWon}
            onMarkNotWon={markReferralNotWon}
          />
        )}
        {!brand.directoryOnly && activeView === "events" && (
          <EventsView
            events={events}
            rsvps={rsvps}
            memberById={memberById}
            currentMemberId={currentMember?.id ?? ""}
            onCreate={() => {
              if (role === "admin") {
                openEventComposer();
              } else {
                setFocusSupportRequest(true);
                setSupportCategory("Event proposal");
                setSupportDetail("I would like to propose an event. Suggested topic, date, location, and audience: ");
                selectNav("support");
              }
            }}
            onRsvp={setEventRsvp}
            onToggleCheckIn={toggleCheckIn}
            canCreate={role === "admin"}
          />
        )}
        {!brand.directoryOnly && activeView === "learn" && <LearnView />}
        {!brand.directoryOnly && activeView === "tools" && (
          <ToolsView
            referrals={referrals}
            currentMemberId={currentMember?.id ?? ""}
            memberById={memberById}
            members={members}
            businessById={businessById}
            currentMember={currentMember}
            currentBusiness={currentBusiness}
            onGetHelp={() => selectNav("support")}
            initialToolId={pendingToolId}
            onInitialToolConsumed={() => setPendingToolId(null)}
          />
        )}
        {!brand.directoryOnly && activeView === "support" && (
          <SupportView
            requests={requests}
            selectedCategory={supportCategory}
            detail={supportDetail}
            onCategory={setSupportCategory}
            onDetail={setSupportDetail}
            focusRequest={focusSupportRequest}
            onRequestFocused={() => setFocusSupportRequest(false)}
            onCreateRequest={createSupportRequest}
          />
        )}
        {!brand.directoryOnly && activeView === "profile" && (
          <ProfileView member={currentMember} business={currentBusiness} onEdit={openMemberEditor} />
        )}
        {!brand.directoryOnly && activeView === "admin" && role === "admin" && (
          <AdminView
            businesses={businesses}
            members={members}
            referrals={referrals}
            events={events}
            rsvps={rsvps}
            requests={requests}
            posts={posts}
            comments={comments}
            reactions={reactions}
            importNote={importNote}
            adminNote={adminNote}
            onAdminAction={setAdminNote}
            onImport={handleImport}
            currentMember={currentMember}
            onUpdateMembers={setMembers}
            onUpdateBusinesses={setBusinesses}
            onUpdatePosts={setPosts}
            onUpdateComments={setComments}
            onUpdateReactions={setReactions}
            onUpdateRequests={setRequests}
            onUpdateEvents={setEvents}
            onUpdateRsvps={setRsvps}
            onUpdateReferrals={setReferrals}
            persistEnabled={persistLocal}
            onResetData={resetDemoData}
            initialTab={adminInitialTab ?? (members.some((member) => member.pending) ? "members" : "reports")}
          />
        )}
      </main>

      <nav className="glass-panel mobile-nav" aria-label="Mobile primary">
        {mobilePrimaryNav.map((item) => (
          <button
            key={item.key}
            ref={activeView === item.key ? activeNavRef : null}
            className={activeView === item.key ? "active" : ""}
            onClick={() => selectNav(item.key)}
            aria-label={item.label}
            aria-current={activeView === item.key ? "page" : undefined}
          >
            <span className="mobile-icon">
              <NavIcon icon={item.icon} />
            </span>
            <span>{item.label}</span>
          </button>
        ))}
        {<button className={moreOpen || mobileMoreNav.some((item) => item.key === activeView) ? "active" : ""} onClick={() => setMoreOpen((open) => !open)} aria-label="More" aria-expanded={moreOpen} aria-controls="mobile-more-menu">
          <span className="mobile-icon">•••</span><span>More</span>
        </button>}
      </nav>
      {moreOpen && <div id="mobile-more-menu" className="mobile-more-menu glass-panel">{mobileMoreNav.map((item) => <button key={item.key} className={activeView === item.key ? "active" : ""} onClick={() => selectNav(item.key)}><NavIcon icon={item.icon} /><span>{item.label}</span></button>)}<button onClick={() => void signOutCurrentUser()}>Sign out</button></div>}

      {activeBusiness && (
        <BusinessModal
          business={activeBusiness}
          members={membersByBusiness.get(activeBusiness.id) ?? []}
          onClose={() => setActiveBusiness(null)}
          spanish={brand.spanish}
          onGiveReferral={
            !brand.directoryOnly && activeBusiness.id !== currentMember?.businessId &&
            eligibleReferralMembers(membersByBusiness.get(activeBusiness.id) ?? [], currentMember?.id ?? "").length > 0
              ? () => openReferralForBusiness(activeBusiness)
              : undefined
          }
        />
      )}

      {activeMember && draftMember && (
        <MemberModal
          draft={draftMember}
          business={businessById.get(draftMember.businessId)}
          onChange={setDraftMember}
          onClose={() => setActiveMember(null)}
          onSave={saveMember}
        />
      )}

      {referralComposerOpen && currentMember && (
        <GiveReferralModal
          draft={referralDraft}
          members={members}
          businessById={businessById}
          currentMemberId={currentMember.id}
          editing={Boolean(editingReferralId)}
          onChange={setReferralDraft}
          onClose={() => setReferralComposerOpen(false)}
          onSubmit={submitReferral}
        />
      )}

      {eventComposerOpen && currentMember && (
        <CreateEventModal
          draft={eventDraft}
          onChange={setEventDraft}
          onClose={() => setEventComposerOpen(false)}
          onSubmit={submitEvent}
        />
      )}
    </div>
  );
}

function AdBanner({ ads, spanish = false }: { ads: MemberAd[]; spanish?: boolean }) {
  const [activeAd, setActiveAd] = useState(0);
  useEffect(() => {
    if (ads.length < 2) return;
    const timer = window.setInterval(() => {
      setActiveAd((current) => (current + 1) % ads.length);
    }, 10_000);
    return () => window.clearInterval(timer);
  }, [ads.length]);
  const ad = ads[activeAd % ads.length];
  if (!ad) return null;
  return (
    <aside key={`${activeAd}-${ad.sponsor}`} className="sponsor-banner" aria-label={spanish ? "Miembro destacado" : "Member spotlight"}>
      <div className="sponsor-mark">
        <img src={ad.logo} alt={`${ad.sponsor} logo`} />
      </div>
      <div className="sponsor-message" aria-live="off">
        <p><span>{spanish ? "Promoción de miembro" : "Sample member promotion"}</span>{ad.sponsor}</p>
        <div className="sponsor-copy">
          <strong>{ad.headline}</strong>
          <small>{ad.copy}</small>
        </div>
      </div>
    </aside>
  );
}

function LogoBlock({ large = false }: { large?: boolean }) {
  if (large) {
    // Login / hero: chrome mark with the full association name.
    return (
      <div className="brand-logo large-logo chrome-mark">
        <SbraMark />
        <span>Small Business Resource Association</span>
      </div>
    );
  }
  // Compact (sidebar/header): the chrome SBRA "A" mark in a graphite tile.
  return (
    <div className="brand-logo chrome-mark">
      <SbraMark />
    </div>
  );
}

function TierBadge({ tier }: { tier: MembershipTier }) {
  return <span className={`tier-badge tier-${tier}`}>{tierLabels[tier]}</span>;
}

function NavButton({
  item,
  active,
  onClick
}: {
  item: NavItem;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button className={active ? "nav-item active" : "nav-item"} onClick={onClick} aria-current={active ? "page" : undefined}>
      <span>
        <span className="nav-icon">
          <NavIcon icon={item.icon} />
        </span>
        {item.label}
      </span>

    </button>
  );
}

function NavIcon({ icon }: { icon: ViewKey }) {
  const common = {
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true
  };

  if (icon === "community") {
    return (
      <svg {...common}>
        <path d="M3 10.5 12 3l9 7.5" />
        <path d="M5 10v10h14V10" />
        <path d="M9 20v-6h6v6" />
      </svg>
    );
  }

  if (icon === "directory") {
    return (
      <svg {...common}>
        <path d="M8 7a4 4 0 1 0 8 0 4 4 0 0 0-8 0Z" />
        <path d="M4 21a8 8 0 0 1 16 0" />
      </svg>
    );
  }

  if (icon === "referrals") {
    return (
      <svg {...common}>
        <path d="M4 8h13" />
        <path d="m14 5 3 3-3 3" />
        <path d="M20 16H7" />
        <path d="m10 13-3 3 3 3" />
      </svg>
    );
  }

  if (icon === "events") {
    return (
      <svg {...common}>
        <rect x="3" y="4" width="18" height="17" rx="2" />
        <path d="M3 9h18" />
        <path d="M8 2v4" />
        <path d="M16 2v4" />
      </svg>
    );
  }

  if (icon === "learn") {
    return (
      <svg {...common}>
        <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5v-16Z" />
        <path d="M8 7h8" />
        <path d="M8 11h6" />
      </svg>
    );
  }

  if (icon === "support") {
    return (
      <svg {...common}>
        <path d="M12 21s8-4.5 8-11a5 5 0 0 0-8-4 5 5 0 0 0-8 4c0 6.5 8 11 8 11Z" />
      </svg>
    );
  }

  if (icon === "profile") {
    return (
      <svg {...common}>
        <circle cx="12" cy="8" r="4" />
        <path d="M5 21a7 7 0 0 1 14 0" />
      </svg>
    );
  }

  if (icon === "tools") {
    return (
      <svg {...common}>
        <path d="M14.7 6.3a4 4 0 0 0-5.4 5.2L3 17.8 6.2 21l6.3-6.3a4 4 0 0 0 5.2-5.4l-2.6 2.6-2.2-.4-.4-2.2 2.6-2.6Z" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <path d="M4 6h16" />
      <path d="M4 12h16" />
      <path d="M4 18h16" />
      <path d="M8 3v18" />
      <path d="M16 3v18" />
    </svg>
  );
}

function UtilityIcon({ icon }: { icon: "bell" | "settings" | "paperclip" }) {
  const common = {
    width: "18",
    height: "18",
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round" as const,
    strokeLinejoin: "round" as const,
    "aria-hidden": true
  };

  if (icon === "bell") {
    return (
      <svg {...common}>
        <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9" />
        <path d="M10 21h4" />
      </svg>
    );
  }

  if (icon === "settings") {
    return (
      <svg {...common}>
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1A2 2 0 1 1 4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9l-.1-.1A2 2 0 1 1 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3 1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1A2 2 0 1 1 19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.1a2 2 0 1 1 0 4H21a1.7 1.7 0 0 0-1.6 1Z" />
      </svg>
    );
  }

  return (
    <svg {...common}>
      <path d="m21.4 11.6-8.5 8.5a6 6 0 0 1-8.5-8.5l8.9-8.9a4 4 0 0 1 5.7 5.7l-8.9 8.9a2 2 0 0 1-2.8-2.8l8.5-8.5" />
    </svg>
  );
}

function CommunityView({
  events,
  onViewReferrals,
  posts,
  referrals,
  memberById,
  businessById,
  reactions,
  comments,
  currentMemberId,
  openComments,
  commentDrafts,
  authorInitials,
  composerOpen,
  postDraft,
  postCategory,
  attachments,
  onOpenComposer,
  onPostDraft,
  onPostCategory,
  onAddFiles,
  onRemoveAttachment,
  onCreatePost,
  onToggleReaction,
  onToggleCommentThread,
  onCommentDraft,
  onAddComment,
  onCancelPost,
  onFindMember,
  onGiveReferral,
  onViewEvents
}: {
  events: CommunityEvent[];
  onViewReferrals: () => void;
  posts: CommunityPost[];
  referrals: Referral[];
  memberById: Map<string, Member>;
  businessById: Map<string, Business>;
  reactions: Reaction[];
  comments: Comment[];
  currentMemberId: string;
  openComments: string[];
  commentDrafts: Record<string, string>;
  authorInitials: string;
  composerOpen: boolean;
  postDraft: string;
  postCategory: string;
  attachments: PostAttachment[];
  onOpenComposer: () => void;
  onPostDraft: (value: string) => void;
  onPostCategory: (value: string) => void;
  onAddFiles: (files: FileList | null) => void;
  onRemoveAttachment: (id: string) => void;
  onCreatePost: () => void;
  onToggleReaction: (postId: string) => void;
  onToggleCommentThread: (postId: string) => void;
  onCommentDraft: (postId: string, value: string) => void;
  onAddComment: (postId: string) => void;
  onCancelPost: () => void;
  onFindMember: () => void;
  onGiveReferral: () => void;
  onViewEvents: () => void;
}) {
  const pendingCount = referrals.filter((referral) => referral.receiverId === currentMemberId && referral.status === "sent").length;
  const nextEvent = events.filter((event) => event.startsAt > Date.now() && event.status !== "canceled").sort((a,b) => a.startsAt - b.startsAt)[0];

  return (
    <>
    <section className="quick-actions" aria-label="Quick actions">
      <button className="glass-panel quick-action" onClick={onFindMember}><span className="quick-action-icon">⌕</span><span><strong>Find a member</strong><small>Search businesses and services</small></span></button>
      <button className="glass-panel quick-action" onClick={onGiveReferral}><span className="quick-action-icon">↗</span><span><strong>Give a referral</strong><small>Connect a lead with a member</small></span></button>
      <button className="glass-panel quick-action" onClick={onViewEvents}><span className="quick-action-icon">◇</span><span><strong>View events</strong><small>RSVP to upcoming gatherings</small></span></button>
    </section>
    <section className="home-priorities" aria-label="Your next steps">
      <div className="glass-panel priority-card">
        <p className="section-label">Your referrals</p>
        <h3>{pendingCount ? pendingCount + " awaiting an update" : "You’re all caught up"}</h3>
        <p>{pendingCount ? "Let members know how their introductions worked out." : "Your received and sent referrals are all in one place."}</p>
        <button className="link-button" onClick={onViewReferrals}>View referrals →</button>
      </div>
      <div className="glass-panel priority-card">
        <p className="section-label">Next event</p>
        <h3>{nextEvent?.title ?? "More connections ahead"}</h3>
        <p>{nextEvent ? formatEventTime(nextEvent.startsAt, nextEvent.endsAt) : "Check the calendar for upcoming gatherings."}</p>
        {nextEvent && <p>{nextEvent.venueName}</p>}
        <button className="link-button" onClick={onViewEvents}>View events & RSVP →</button>
      </div>
    </section>
    <h3 className="feed-heading">Community updates</h3>
    <section className="content-grid">
      <div className="feed-column">
        <div className="glass-panel composer">
          <div className="avatar">{authorInitials}</div>
          {composerOpen ? (
            <div className="composer-form">
              <textarea
                aria-label="New community post"
                autoFocus
                placeholder="Share a win, ask for a referral, or post an opportunity..."
                value={postDraft}
                onChange={(event) => onPostDraft(event.target.value)}
              />
              {attachments.length > 0 && (
                <div className="attachment-preview-list">
                  {attachments.map((attachment) => (
                    <div className="draft-attachment" key={attachment.id}>
                      <AttachmentPreview attachment={attachment} />
                      <button onClick={() => onRemoveAttachment(attachment.id)} aria-label={`Remove ${attachment.name}`}>
                        Remove
                      </button>
                    </div>
                  ))}
                </div>
              )}
              <div className="composer-category">
                <span className="section-label">Category</span>
                <div className="category-chips">
                  {postCategories.map((category) => (
                    <button
                      key={category}
                      type="button"
                      className={postCategory === category ? "category-chip active" : "category-chip"}
                      onClick={() => onPostCategory(category)}
                    >
                      {category}
                    </button>
                  ))}
                </div>
              </div>
              <div className="composer-actions">
                <label className="secondary-button file-button">
                  <UtilityIcon icon="paperclip" />
                  Add file
                  <input
                    type="file"
                    multiple
                    accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.csv"
                    onChange={(event) => {
                      onAddFiles(event.target.files);
                      event.currentTarget.value = "";
                    }}
                  />
                </label>
                <button className="secondary-button" onClick={onCancelPost}>
                  Cancel
                </button>
                <button
                  className="primary-button"
                  onClick={onCreatePost}
                  disabled={postDraft.trim().length === 0 && attachments.length === 0}
                >
                  Post
                </button>
              </div>
            </div>
          ) : (
            <button className="composer-input" onClick={onOpenComposer}>
              Share a win, ask for a referral, or post an opportunity...
            </button>
          )}
        </div>

        {posts.map((post) => {
          const postReactions = reactions.filter((reaction) => reaction.postId === post.id);
          const reactionCount = post.reactions + postReactions.length;
          const iReacted = postReactions.some(
            (reaction) => reaction.memberId === currentMemberId && reaction.type === "celebrate"
          );
          const postComments = comments
            .filter((comment) => comment.postId === post.id)
            .sort((a, b) => a.createdAt - b.createdAt);
          const commentCount = postComments.length;
          const threadOpen = openComments.includes(post.id);
          return (
            <article className="glass-panel post-card" key={post.id}>
              <div className="post-head">
                <div className={`avatar ${post.tone}`}>{initials(post.author)}</div>
                <div className="post-author">
                  <h3>{post.author}<span className="member-check" aria-label="Community member">✓</span></h3>
                  <p>{post.businessName}</p>
                </div>
                <span className={`pill ${post.tone === "violet" ? "violet" : ""}`}>{post.category}</span>
                <button className="post-menu" aria-label={`More options for ${post.author}'s post`}>•••</button>
              </div>
              {post.attachments && post.attachments.length > 0 && (
                <div className={post.attachments.some((attachment) => attachment.kind === "image") ? "post-attachments media-grid" : "post-attachments"}>
                  {post.attachments.map((attachment) => (
                    <AttachmentPreview attachment={attachment} key={attachment.id} />
                  ))}
                </div>
              )}
              <div className="post-actions">
                <button className={iReacted ? "post-action active" : "post-action"} onClick={() => onToggleReaction(post.id)} aria-label="Celebrate post">
                  <span aria-hidden="true">{iReacted ? "♥" : "♡"}</span>
                </button>
                <button className={threadOpen ? "post-action active" : "post-action"} onClick={() => onToggleCommentThread(post.id)} aria-label="Comment on post">
                  <span aria-hidden="true">◯</span>
                </button>
                <button className="post-action" aria-label="Share post"><span aria-hidden="true">↗</span></button>
                <button className="post-action save-action" aria-label="Save post"><span aria-hidden="true">◇</span></button>
              </div>
              <p className="post-likes"><strong>{reactionCount.toLocaleString()} celebrations</strong></p>
              <p className="post-copy"><strong>{post.author}</strong> {post.body}</p>
              {post.note && (
                <div className="reply-box">
                  <strong>Community note</strong>
                  <span>{post.note}</span>
                </div>
              )}
              <button className="view-comments" onClick={() => onToggleCommentThread(post.id)}>
                {threadOpen ? "Hide comments" : commentCount === 0 ? "Add a comment" : `View ${commentCount} ${commentCount === 1 ? "comment" : "comments"}`}
              </button>
              <time className="post-time">{post.timeAgo}</time>
              {threadOpen && (
                <div className="comment-thread">
                  {postComments.map((comment) => (
                    <div className="comment-row" key={comment.id}>
                      <div className="mini-avatar blue">{initials(comment.authorName)}</div>
                      <div className="comment-body">
                        <strong>{comment.authorName}</strong>
                        <p>{comment.body}</p>
                      </div>
                    </div>
                  ))}
                  <div className="comment-composer">
                    <input
                      aria-label="Add a comment"
                      placeholder="Add a comment…"
                      value={commentDrafts[post.id] ?? ""}
                      onChange={(event) => onCommentDraft(post.id, event.target.value)}
                      onKeyDown={(event) => {
                        if (event.key === "Enter") {
                          event.preventDefault();
                          onAddComment(post.id);
                        }
                      }}
                    />
                    <button className="primary-button" onClick={() => onAddComment(post.id)}>
                      Reply
                    </button>
                  </div>
                </div>
              )}
            </article>
          );
        })}
      </div>


    </section>
    </>
  );
}

function AttachmentPreview({ attachment }: { attachment: PostAttachment }) {
  if (attachment.kind === "image") {
    return (
      <div className="image-attachment">
        {attachment.url ? <img src={attachment.url} alt={attachment.name} /> : <span>{attachment.label ?? attachment.name}</span>}
      </div>
    );
  }

  return (
    <div className="file-attachment">
      <UtilityIcon icon="paperclip" />
      <span>{attachment.name}</span>
    </div>
  );
}

function DirectoryView({
  businesses,
  membersByBusiness,
  categories,
  categoryFilter,
  search,
  onCategoryFilter,
  onSearch,
  onOpenBusiness,
  spanish = false,
  allowOffers = true,
  compact = false
}: {
  businesses: Business[];
  membersByBusiness: Map<string, Member[]>;
  categories: string[];
  categoryFilter: string;
  search: string;
  onCategoryFilter: (value: string) => void;
  onSearch: (value: string) => void;
  onOpenBusiness: (business: Business) => void;
  spanish?: boolean;
  allowOffers?: boolean;
  compact?: boolean;
}) {
  const [offersOnly, setOffersOnly] = useState(false);
  const visibleBusinesses = allowOffers && offersOnly ? businesses.filter((business) => business.memberOffer) : businesses;

  return (
    <section className={compact ? "directory-view compact" : "directory-view"}>
      {allowOffers && <div className="view-switch" role="group" aria-label="Directory view">
        <button aria-pressed={!offersOnly} onClick={() => setOffersOnly(false)}>All members</button>
        <button aria-pressed={offersOnly} onClick={() => setOffersOnly(true)}>Member offers</button>
      </div>}
      <div className="glass-panel toolbar">
        <input
          aria-label={spanish ? "Buscar negocios miembros" : "Search member businesses"}
          placeholder={spanish ? "Buscar por negocio, servicio o necesidad..." : "Search by business, service, or referral need..."}
          value={search}
          onChange={(event) => onSearch(event.target.value)}
        />
        <select aria-label={spanish ? "Filtrar por categoría" : "Filter by category"} value={categoryFilter} onChange={(event) => onCategoryFilter(event.target.value)}>
          <option value="all">{spanish ? "Todas las categorías" : "All categories"}</option>
          {categories.map((category) => (
            <option value={category} key={category}>
              {category}
            </option>
          ))}
        </select>
      </div>
      <p className="result-count" role="status">{visibleBusinesses.length} {spanish ? "negocios" : offersOnly ? "member offers" : "member businesses"}</p>
      <div className="biz-grid">
        {visibleBusinesses.map((business) => {
          const primaryContact = (membersByBusiness.get(business.id) ?? []).find((member) => member.isOwner)
            ?? (membersByBusiness.get(business.id) ?? [])[0];
          return (
            <button className="glass-panel biz-card" key={business.id} onClick={() => onOpenBusiness(business)}>
              <div className="biz-card-head">
                <span className="mini-avatar business-logo">
                  {business.logo ? <img src={business.logo} alt={`${business.name} logo`} /> : initials(business.name)}
                </span>
                <div>
                  <strong>{business.name}</strong>
                  <small>{business.category} · {business.city}</small>
                </div>
              </div>
              <p className="biz-desc">{business.description}</p>
              {offersOnly && business.memberOffer && (
                <div className="biz-member-offer">
                  <span>Member savings</span>
                  <p>{formatMemberOffer(business.memberOffer)}</p>
                </div>
              )}
              <div className="biz-card-foot">
                <span>{primaryContact ? primaryContact.name : "Member"}</span>
                <strong>{spanish ? "Ver perfil →" : "View profile →"}</strong>
              </div>
            </button>
          );
        })}
        {visibleBusinesses.length === 0 && <div className="empty-state">{spanish ? "No hay negocios que coincidan con estos filtros." : "No member businesses match these filters yet."}</div>}
      </div>
    </section>
  );
}

function formatMemberOffer(offer: string) {
  return offer
    .replace(/<br\s*\/?\s*>/gi, " — ")
    .replace(/Monetary Value of Discount or Offer\*?:\s*/i, "")
    .replace(/^Member Offer:\s*/i, "")
    .trim();
}

function BusinessModal({
  business,
  members,
  onClose,
  onGiveReferral,
  spanish = false
}: {
  business: Business;
  members: Member[];
  onClose: () => void;
  onGiveReferral?: () => void;
  spanish?: boolean;
}) {
  const dialogRef = useDialogFocus(onClose);
  return (
    <div className="modal-backdrop open" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={dialogRef} tabIndex={-1} className="glass-panel profile-modal" role="dialog" aria-modal="true" aria-labelledby="business-name">
        <button className="modal-close" onClick={onClose} aria-label={spanish ? "Cerrar perfil del negocio" : "Close business profile"}>
          {spanish ? "Cerrar" : "Close"}
        </button>
        <div className="modal-head">
          <div className="avatar large business-logo">
            {business.logo ? <img src={business.logo} alt={`${business.name} logo`} /> : initials(business.name)}
          </div>
          <div>
            <p className="section-label">{spanish ? "Negocio miembro" : "Member business"}</p>
            <h3 id="business-name">{business.name}</h3>
            <p>{business.category} · {business.city}</p>
          </div>
        </div>

        <p className="post-copy">{business.description}</p>

        <div className="biz-detail-grid">
          <div>
            <span className="section-label">{spanish ? "Servicios ofrecidos" : "Services offered"}</span>
            <div className="biz-services">
              {splitList(business.servicesOffered).map((service) => (
                <span className="service-chip" key={service}>
                  {service}
                </span>
              ))}
            </div>
          </div>
          <div>
            <span className="section-label">{spanish ? "Conexiones buscadas" : "Referrals wanted"}</span>
            <p>{business.referralsWanted || (spanish ? "Abierto a nuevas conexiones." : "Open to all introductions.")}</p>
          </div>
          <div>
            <span className="section-label">{spanish ? "Contacto" : "Contact"}</span>
            <p>
              {business.website && (
                <>
                  <a href={business.website} target="_blank" rel="noreferrer">{spanish ? "Visitar sitio web" : "Visit website"}</a>
                  <br />
                </>
              )}
              {business.address}
              {business.address && business.city ? ", " : ""}
              {business.city}
            </p>
          </div>
          {business.memberOffer && (
            <div>
              <span className="section-label">{spanish ? "Oferta para miembros" : "Member offer"}</span>
              <p>{business.memberOffer}</p>
            </div>
          )}
        </div>

        <div className="member-list">
          <span className="section-label">{spanish ? `Miembros (${members.length})` : `Team (${members.length})`}</span>
          {members.map((member) => (
            <div className="member-row" key={member.id}>
              <div className="mini-avatar blue member-photo">
                {member.photo ? <img src={member.photo} alt="" /> : initials(member.name)}
              </div>
              <div className="member-row-main">
                <strong>
                  {member.name}
                  {member.isOwner && <span className="owner-badge">Owner</span>}
                </strong>
                <small>{member.title}</small>
                {member.bio && <p>{member.bio}</p>}
              </div>
              <div className="member-row-contact">
                {member.email ? (
                  <a href={`mailto:${member.email}`}>{member.email}</a>
                ) : (
                  <span>{spanish ? "Correo no disponible" : "Email unavailable"}</span>
                )}
                <span>{member.phone}</span>
              </div>
            </div>
          ))}
          {members.length === 0 && <p>{spanish ? "No hay miembros disponibles." : "No members listed yet."}</p>}
        </div>
        {onGiveReferral && (
          <div className="modal-actions">
            <button className="primary-button" onClick={onGiveReferral}>Give a referral</button>
          </div>
        )}
      </section>
    </div>
  );
}

// Tools that have a working build. Anything not listed falls back to the
// "coming soon" placeholder so the hub stays complete while we flesh tools out.
const BUILT_TOOLS = new Set([
  "referral-roi",
  "pricing-margin",
  "loan-cashflow",
  "health-scorecard",
  "goal-kpi",
  "invoice-quote",
  "breakeven-onepager",
  "marketing-content",
  "networking-crm",
  "tax-calendar",
  "grant-finder",
  "doc-templates"
]);

// Per-category color accent for the hub cards (kept within the SBRA palette).
const categoryStyle: Record<string, { accent: string; tint: string }> = {
  money: { accent: "#4aa3ea", tint: "rgba(74, 163, 234, 0.12)" },
  growth: { accent: "#ff5a5f", tint: "rgba(224, 52, 58, 0.14)" },
  strategy: { accent: "#c9cfd7", tint: "rgba(255, 255, 255, 0.08)" },
  resources: { accent: "#f7d744", tint: "rgba(247, 215, 68, 0.14)" }
};

function ToolsView({
  referrals,
  currentMemberId,
  memberById,
  members,
  businessById,
  currentMember,
  currentBusiness,
  onGetHelp,
  initialToolId,
  onInitialToolConsumed
}: {
  referrals: Referral[];
  currentMemberId: string;
  memberById: Map<string, Member>;
  members: Member[];
  businessById: Map<string, Business>;
  currentMember?: Member;
  currentBusiness?: Business;
  onGetHelp: () => void;
  initialToolId?: string | null;
  onInitialToolConsumed?: () => void;
}) {
  const [activeCategory, setActiveCategory] = useState<string>("all");
  const [query, setQuery] = useState("");
  const [openTool, setOpenTool] = useState<ToolDef | null>(null);

  // A home-page quick link can request a specific tool: open it, then clear the
  // request so navigating back to the hub doesn't force it open again.
  useEffect(() => {
    if (!initialToolId) return;
    const match = toolCategories.flatMap((category) => category.tools).find((tool) => tool.id === initialToolId);
    if (match) setOpenTool(match);
    onInitialToolConsumed?.();
  }, [initialToolId, onInitialToolConsumed]);
  const [exportNote, setExportNote] = useState("");
  const [pendingImport, setPendingImport] = useState<ImportPreview | null>(null);
  const importInputRef = useRef<HTMLInputElement | null>(null);
  const importDialogRef = useDialogFocus(() => setPendingImport(null), Boolean(pendingImport));

  function flashNote(message: string) {
    setExportNote(message);
    window.setTimeout(() => setExportNote(""), 5000);
  }
  function handleExport() {
    const ok = downloadToolData();
    flashNote(ok ? "Your data is downloading as a JSON file." : "Nothing saved yet — use a tool first, then export.");
  }
  function handleImportFile(file: File) {
    const reader = new FileReader();
    reader.onload = () => {
      let preview: ImportPreview;
      try {
        preview = previewToolData(JSON.parse(String(reader.result)));
      } catch {
        flashNote("Couldn't read that file — make sure it's a JSON export.");
        return;
      }
      if (!preview.ok) {
        flashNote(preview.message);
        return;
      }
      setPendingImport(preview);
    };
    reader.onerror = () => flashNote("Couldn't read that file.");
    reader.readAsText(file);
  }
  function confirmImport() {
    if (!pendingImport) return;
    const result = importToolData({ version: 1, data: pendingImport.data });
    setPendingImport(null);
    flashNote(result.message);
  }

  const toolCount = toolCategories.reduce((sum, category) => sum + category.tools.length, 0);
  const q = query.trim().toLowerCase();
  const shownCategories = (activeCategory === "all"
    ? toolCategories
    : toolCategories.filter((category) => category.key === activeCategory)
  )
    .map((category) => ({
      ...category,
      tools: category.tools.filter(
        (tool) => !q || `${tool.name} ${tool.tagline} ${tool.description}`.toLowerCase().includes(q)
      )
    }))
    .filter((category) => category.tools.length > 0);

  if (openTool) {
    const back = (
      <button className="tool-back" onClick={() => setOpenTool(null)}>
        ← All tools
      </button>
    );

    let body: ReactElement;
    if (openTool.id === "referral-roi") {
      body = <ReferralRoiTool referrals={referrals} currentMemberId={currentMemberId} memberById={memberById} />;
    } else if (openTool.id === "pricing-margin") {
      body = <PricingMarginTool />;
    } else if (openTool.id === "loan-cashflow") {
      body = <LoanCashFlowTool />;
    } else if (openTool.id === "health-scorecard") {
      body = <HealthScorecardTool />;
    } else if (openTool.id === "goal-kpi") {
      body = <GoalKpiTool />;
    } else if (openTool.id === "invoice-quote") {
      body = <InvoiceQuoteTool currentMember={currentMember} currentBusiness={currentBusiness} />;
    } else if (openTool.id === "breakeven-onepager") {
      body = <BreakEvenTool currentBusiness={currentBusiness} />;
    } else if (openTool.id === "marketing-content") {
      body = <MarketingContentTool currentBusiness={currentBusiness} onRequestAi={onGetHelp} />;
    } else if (openTool.id === "networking-crm") {
      body = <BusinessCrmTool key={currentBusiness?.id ?? currentMember?.businessId} businessId={currentBusiness?.id ?? currentMember?.businessId ?? "member-business"} members={members} businessById={businessById} referrals={referrals} currentMemberId={currentMemberId} />;
    } else if (openTool.id === "tax-calendar") {
      body = <TaxCalendarTool />;
    } else if (openTool.id === "grant-finder") {
      body = <GrantFinderTool />;
    } else if (openTool.id === "doc-templates") {
      body = <DocTemplatesTool currentBusiness={currentBusiness} />;
    } else {
      body = (
        <article className="glass-panel tool-detail">
          <p className="tool-detail-copy">{openTool.description}</p>
          <div className="tool-detail-note">
            <strong>Coming soon.</strong> This tool is on the Collab roadmap — the working version
            gets built out next. Tell us how you'd use it and we'll prioritize it.
          </div>
          <div className="tool-detail-actions">
            <button className="primary-button" onClick={onGetHelp}>Request this tool</button>
            <button className="secondary-button" onClick={() => setOpenTool(null)}>Back to tools</button>
          </div>
        </article>
      );
    }

    const openCategory = toolCategories.find((category) => category.tools.some((tool) => tool.id === openTool.id));
    const dstyle = openCategory ? categoryStyle[openCategory.key] : undefined;

    return (
      <section
        className="tools-page tool-detail-page"
        style={dstyle ? ({ ["--accent" as string]: dstyle.accent, ["--tint" as string]: dstyle.tint }) : undefined}
      >
        {back}
        <article className="glass-panel tool-detail-hero">
          <span className="tool-detail-icon" aria-hidden="true">{openTool.icon}</span>
          <div className="tool-detail-hero-text">
            <p className="section-label">{openCategory?.title ?? "Member tool"}</p>
            <h3>{openTool.name}</h3>
            <p className="tool-detail-sub">{openTool.description}</p>
          </div>
        </article>
        {body}
      </section>
    );
  }

  return (
    <section className="tools-page">
      <article className="glass-panel tools-hero">
        <div className="tools-hero-main">
          <p className="section-label">Member toolkit</p>
          <h3>Power tools to run and grow your business</h3>
          <p>Calculators, generators, and templates for growing your business.</p>
        </div>
        <div className="tools-hero-stats" aria-hidden="true">
          <div><strong>{toolCount}</strong><span>Tools</span></div>
          <div className="stat-divider" />
          <div><strong>{toolCategories.length}</strong><span>Categories</span></div>
        </div>
      </article>

      <div className="tools-toolbar">
        <div className="tools-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" />
            <path d="m20 20-3.5-3.5" />
          </svg>
          <input
            value={query}
            placeholder="Search tools…"
            onChange={(event) => setQuery(event.target.value)}
            aria-label="Search tools"
          />
          {query && <button className="tools-search-clear" onClick={() => setQuery("")} aria-label="Clear search">×</button>}
        </div>
        <div className="tools-filters" role="tablist" aria-label="Tool categories">
          <button
            className={activeCategory === "all" ? "tool-chip active" : "tool-chip"}
            onClick={() => setActiveCategory("all")}
          >
            All
          </button>
          {toolCategories.map((category) => (
            <button
              key={category.key}
              className={activeCategory === category.key ? "tool-chip active" : "tool-chip"}
              onClick={() => setActiveCategory(category.key)}
            >
              {category.title}
            </button>
          ))}
        </div>
        <button className="secondary-button tools-export" onClick={handleExport}>Export my data</button>
        <button className="secondary-button" onClick={() => importInputRef.current?.click()}>Import</button>
        <input
          ref={importInputRef}
          type="file"
          accept="application/json,.json"
          hidden
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) handleImportFile(file);
            event.target.value = "";
          }}
        />
      </div>
      {exportNote && <p className="tool-hint tools-export-note">{exportNote}</p>}

      {pendingImport && (
        <div ref={importDialogRef} tabIndex={-1} className="import-overlay" role="dialog" aria-modal="true" aria-label="Confirm import">
          <div className="glass-panel import-dialog">
            <h4>Import this data?</h4>
            <p className="tool-hint">This will restore the following on this device{pendingImport.entries.some((e) => e.hadExisting) ? ", replacing what's currently saved for the marked items" : ""}:</p>
            <ul className="import-list">
              {pendingImport.entries.map((e) => (
                <li key={e.key}>
                  <span>{e.label}</span>
                  {e.hadExisting && <span className="import-overwrite">overwrites existing</span>}
                </li>
              ))}
            </ul>
            <div className="tool-detail-actions">
              <button className="primary-button" onClick={confirmImport}>
                Import{pendingImport.entries.some((e) => e.hadExisting) ? " & overwrite" : ""}
              </button>
              <button className="secondary-button" onClick={() => setPendingImport(null)}>Cancel</button>
            </div>
          </div>
        </div>
      )}

      {shownCategories.length === 0 && (
        <article className="glass-panel tool-panel tools-empty">
          <p>No tools match “{query}”.</p>
          <button className="secondary-button" onClick={() => setQuery("")}>Clear search</button>
        </article>
      )}

      {shownCategories.map((category) => {
        const style = categoryStyle[category.key];
        return (
          <section className="tool-category" key={category.key} aria-labelledby={`tool-cat-${category.key}`}>
            <div className="tool-category-head">
              <h4 id={`tool-cat-${category.key}`}>
                {category.title}
                <span className="tool-cat-count">{category.tools.length} {category.tools.length === 1 ? "tool" : "tools"}</span>
              </h4>
              <p>{category.blurb}</p>
            </div>
            <div className="tools-grid">
              {category.tools.map((tool) => (
                <button
                  className="glass-panel tool-card"
                  key={tool.id}
                  onClick={() => setOpenTool(tool)}
                  style={style ? ({ ["--accent" as string]: style.accent, ["--tint" as string]: style.tint }) : undefined}
                >
                  <span className="tool-card-icon" aria-hidden="true">{tool.icon}</span>
                  {!BUILT_TOOLS.has(tool.id) && <span className="tool-card-status">Soon</span>}
                  <h5>{tool.name}</h5>
                  <p>{tool.tagline}</p>
                  <span className="tool-card-open">{BUILT_TOOLS.has(tool.id) ? "Open" : "Preview"} <span className="tool-card-arrow" aria-hidden="true">→</span></span>
                </button>
              ))}
            </div>
          </section>
        );
      })}
    </section>
  );
}

// Shared helpers for the calculator tools.
function usd(n: number) {
  if (!Number.isFinite(n)) return "$0";
  return `$${Math.round(n).toLocaleString()}`;
}
function toNum(value: string) {
  const n = parseFloat(value);
  return Number.isFinite(n) ? n : 0;
}

function ToolField({
  label,
  value,
  onChange,
  prefix,
  suffix,
  placeholder,
  step
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  prefix?: string;
  suffix?: string;
  placeholder?: string;
  step?: string;
}) {
  return (
    <label className="tool-field">
      <span>{label}</span>
      <span className="tool-input-wrap">
        {prefix && <span className="tool-affix">{prefix}</span>}
        <input
          type="number"
          inputMode="decimal"
          min="0"
          step={step ?? "any"}
          value={value}
          placeholder={placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
        {suffix && <span className="tool-affix suffix">{suffix}</span>}
      </span>
    </label>
  );
}

function ReferralRoiTool({
  referrals,
  currentMemberId,
  memberById
}: {
  referrals: Referral[];
  currentMemberId: string;
  memberById: Map<string, Member>;
}) {
  const stats = useMemo(() => {
    const given = referrals.filter((r) => r.giverId === currentMemberId);
    const received = referrals.filter((r) => r.receiverId === currentMemberId);
    const givenWon = given.filter((r) => r.status === "won");
    const receivedWon = received.filter((r) => r.status === "won");
    const pointsEarned = given.length * REFERRAL_SENT_POINTS + givenWon.length * REFERRAL_WON_BONUS_POINTS;
    const receivedDecided = received.filter(
      (r) => r.status === "won" || r.status === "not_won"
    ).length;
    const winRate = receivedDecided > 0 ? Math.round((receivedWon.length / receivedDecided) * 100) : 0;
    return {
      givenCount: given.length,
      receivedCount: received.length,
      givenWonCount: givenWon.length,
      pointsEarned,
      winRate
    };
  }, [referrals, currentMemberId]);

  const memberName = memberById.get(currentMemberId)?.name.split(" ")[0];

  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel">
        <p className="section-label">Your club activity{memberName ? ` · ${memberName}` : ""}</p>
        <div className="tool-metric-grid">
          <div className="tool-metric"><strong>{stats.givenCount}</strong><span>Referrals given</span></div>
          <div className="tool-metric"><strong>{stats.receivedCount}</strong><span>Referrals received</span></div>
          <div className="tool-metric"><strong>{stats.givenWonCount}</strong><span>Successful referrals</span></div>
          <div className="tool-metric"><strong>{stats.pointsEarned}</strong><span>Referral Points</span></div>
        </div>
        {stats.givenCount === 0 && stats.receivedCount === 0 && (
          <p className="tool-hint">Send a referral to earn your first 10 points.</p>
        )}
      </article>

      {(stats.givenCount > 0 || stats.receivedCount > 0) && (
        <article className="glass-panel tool-panel">
          <p className="section-label">Referral breakdown</p>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Direction</th><th>With</th><th>Need</th><th>Status</th><th>Points</th></tr></thead>
              <tbody>
                {[
                  ...referrals.filter((r) => r.giverId === currentMemberId).map((r) => ({ r, dir: "Given", who: memberById.get(r.receiverId)?.name })),
                  ...referrals.filter((r) => r.receiverId === currentMemberId).map((r) => ({ r, dir: "Received", who: memberById.get(r.giverId)?.name }))
                ]
                  .sort((a, b) => b.r.createdAt - a.r.createdAt)
                  .map(({ r, dir, who }) => (
                    <tr key={r.id}>
                      <td>{dir}</td>
                      <td>{who ?? r.prospectName ?? "—"}</td>
                      <td>{r.need}</td>
                      <td><span className={`crm-stage-badge roi-status-${r.status}`}>{referralStatusLabels[r.status]}</span></td>
                      <td>{r.giverId === currentMemberId ? referralPointsForStatus(r.status) : "—"}</td>
                    </tr>
                  ))}
              </tbody>
            </table>
          </div>
        </article>
      )}

      <article className="glass-panel tool-panel">
        <p className="section-label">How points work</p>
        <div className="tool-results">
          <div className="result-tile"><span>Referral sent</span><strong>10 points</strong></div>
          <div className="result-tile accent"><span>Marked Won</span><strong>+40 points</strong></div>
          <div className="result-tile"><span>Total for a win</span><strong>50 points</strong></div>
        </div>
        <p className="tool-hint">The recipient only chooses Won or Not Won. Points are not based on deal size.</p>
      </article>
    </div>
  );
}

type PricedProduct = { id: string; name: string; cost: string; margin: string; price: number; profit: number; markup: number };

function PricingMarginTool() {
  const STORE_KEY = TOOL_KEYS.pricing;
  const [cost, setCost] = useState("40");
  const [margin, setMargin] = useState("45");
  const [fixed, setFixed] = useState("");
  const [productName, setProductName] = useState("");
  const [products, setProducts] = useState<PricedProduct[]>(() => loadTool<PricedProduct[]>(STORE_KEY, []));

  const costNum = toNum(cost);
  const marginNum = Math.min(toNum(margin), 99.9); // margin of 100% would divide by zero
  const price = marginNum > 0 ? costNum / (1 - marginNum / 100) : costNum;
  const profitPerUnit = price - costNum;
  const markup = costNum > 0 ? (profitPerUnit / costNum) * 100 : 0;
  const fixedNum = toNum(fixed);
  const breakEvenUnits = profitPerUnit > 0 ? Math.ceil(fixedNum / profitPerUnit) : 0;

  function persist(next: PricedProduct[]) {
    setProducts(next);
    saveTool(STORE_KEY, next);
  }
  function saveProduct() {
    persist([...products, { id: `p-${Date.now()}`, name: productName.trim() || `Product ${products.length + 1}`, cost, margin, price, profit: profitPerUnit, markup }]);
    setProductName("");
  }

  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel">
        <p className="section-label">Your numbers</p>
        <div className="tool-form">
          <ToolField label="Unit cost" value={cost} onChange={setCost} prefix="$" />
          <ToolField label="Target margin" value={margin} onChange={setMargin} suffix="%" />
          <ToolField label="Fixed costs / month (optional)" value={fixed} onChange={setFixed} prefix="$" placeholder="e.g. 3000" />
        </div>
        <div className="tool-results">
          <div className="result-tile accent"><span>Sell at</span><strong>{usd(price)}</strong></div>
          <div className="result-tile"><span>Profit / unit</span><strong>{usd(profitPerUnit)}</strong></div>
          <div className="result-tile"><span>Markup</span><strong>{markup > 0 ? `${Math.round(markup)}%` : "—"}</strong></div>
          {fixedNum > 0 && (
            <div className="result-tile"><span>Break-even units / mo</span><strong>{profitPerUnit > 0 ? breakEvenUnits.toLocaleString() : "—"}</strong></div>
          )}
        </div>
        <div className="crm-add-actions">
          <label className="tool-field" style={{ flex: "1 1 200px" }}><span>Save as product…</span><span className="tool-input-wrap"><input value={productName} placeholder="e.g. Standard package" onChange={(e) => setProductName(e.target.value)} /></span></label>
          <button className="secondary-button" onClick={saveProduct}>Save product</button>
        </div>
        <p className="tool-hint">Price = cost ÷ (1 − margin). Break-even = fixed costs ÷ profit per unit.</p>
      </article>

      {products.length > 0 && (
        <article className="glass-panel tool-panel">
          <p className="section-label">Your product pricing</p>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Product</th><th>Cost</th><th>Margin</th><th>Price</th><th>Profit</th><th>Markup</th><th></th></tr></thead>
              <tbody>
                {products.map((p) => (
                  <tr key={p.id}>
                    <td>{p.name}</td>
                    <td>{usd(toNum(p.cost))}</td>
                    <td>{toNum(p.margin)}%</td>
                    <td><strong>{usd(p.price)}</strong></td>
                    <td>{usd(p.profit)}</td>
                    <td>{Math.round(p.markup)}%</td>
                    <td className="table-actions"><button className="link-button danger" onClick={() => persist(products.filter((x) => x.id !== p.id))}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}
    </div>
  );
}

type LoanScenario = { id: string; name: string; amount: string; rate: string; term: string; payment: number; totalInterest: number };
type LoanRow = { period: number; payment: number; principal: number; interest: number; balance: number };

function LoanCashFlowTool() {
  const STORE_KEY = TOOL_KEYS.loan;
  const [amount, setAmount] = useState("50000");
  const [rate, setRate] = useState("9");
  const [term, setTerm] = useState("60");
  const [cash, setCash] = useState("");
  const [revenue, setRevenue] = useState("");
  const [expenses, setExpenses] = useState("");
  const [scenarios, setScenarios] = useState<LoanScenario[]>(() => loadTool<LoanScenario[]>(STORE_KEY, []));
  const [scenarioName, setScenarioName] = useState("");
  const [scheduleView, setScheduleView] = useState<"year" | "month">("year");
  const [showSchedule, setShowSchedule] = useState(false);

  const principal = toNum(amount);
  const months = Math.max(1, Math.round(toNum(term)));
  const monthlyRate = toNum(rate) / 100 / 12;
  const payment = monthlyRate > 0 ? (principal * monthlyRate) / (1 - Math.pow(1 + monthlyRate, -months)) : principal / months;
  const totalRepaid = payment * months;
  const totalInterest = totalRepaid - principal;

  const schedule = useMemo<LoanRow[]>(() => {
    let bal = principal;
    const monthly: LoanRow[] = [];
    for (let m = 1; m <= months; m++) {
      const interest = bal * monthlyRate;
      const princPaid = Math.min(payment - interest, bal);
      bal = Math.max(0, bal - princPaid);
      monthly.push({ period: m, payment: princPaid + interest, principal: princPaid, interest, balance: bal });
    }
    if (scheduleView === "month") return monthly;
    const years: LoanRow[] = [];
    for (let y = 0; y * 12 < monthly.length; y++) {
      const slice = monthly.slice(y * 12, y * 12 + 12);
      years.push({
        period: y + 1,
        payment: slice.reduce((s, r) => s + r.payment, 0),
        principal: slice.reduce((s, r) => s + r.principal, 0),
        interest: slice.reduce((s, r) => s + r.interest, 0),
        balance: slice[slice.length - 1].balance
      });
    }
    return years;
  }, [principal, months, monthlyRate, payment, scheduleView]);

  function persistScenarios(next: LoanScenario[]) {
    setScenarios(next);
    saveTool(STORE_KEY, next);
  }
  function saveScenario() {
    const name = scenarioName.trim() || `${usd(principal)} @ ${toNum(rate)}%`;
    persistScenarios([...scenarios, { id: `s-${Date.now()}`, name, amount, rate, term, payment, totalInterest }]);
    setScenarioName("");
  }
  function loadScenario(s: LoanScenario) {
    setAmount(s.amount); setRate(s.rate); setTerm(s.term);
  }

  const revNum = toNum(revenue);
  const expNum = toNum(expenses);
  const showCashFlow = revNum > 0 || expNum > 0;
  const netMonthly = revNum - expNum - payment;
  const cashNum = toNum(cash);
  const runway = netMonthly < 0 && cashNum > 0 ? Math.floor(cashNum / -netMonthly) : 0;

  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel">
        <p className="section-label">Loan terms</p>
        <div className="tool-form">
          <ToolField label="Loan amount" value={amount} onChange={setAmount} prefix="$" />
          <ToolField label="Annual interest rate" value={rate} onChange={setRate} suffix="%" />
          <ToolField label="Term" value={term} onChange={setTerm} suffix="mo" step="1" />
        </div>
        <div className="tool-results">
          <div className="result-tile accent"><span>Monthly payment</span><strong>{usd(payment)}</strong></div>
          <div className="result-tile"><span>Total interest</span><strong>{usd(totalInterest)}</strong></div>
          <div className="result-tile"><span>Total repaid</span><strong>{usd(totalRepaid)}</strong></div>
        </div>
        <div className="crm-add-actions">
          <label className="tool-field" style={{ flex: "1 1 200px" }}><span>Save this scenario as…</span><span className="tool-input-wrap"><input value={scenarioName} placeholder="e.g. Bank A — 5yr" onChange={(e) => setScenarioName(e.target.value)} /></span></label>
          <button className="secondary-button" onClick={saveScenario}>Save scenario</button>
        </div>
      </article>

      {scenarios.length > 0 && (
        <article className="glass-panel tool-panel">
          <p className="section-label">Compare scenarios</p>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Scenario</th><th>Amount</th><th>Rate</th><th>Term</th><th>Payment</th><th>Interest</th><th></th></tr></thead>
              <tbody>
                {scenarios.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{usd(toNum(s.amount))}</td>
                    <td>{toNum(s.rate)}%</td>
                    <td>{s.term} mo</td>
                    <td>{usd(s.payment)}</td>
                    <td>{usd(s.totalInterest)}</td>
                    <td className="table-actions">
                      <button className="link-button" onClick={() => loadScenario(s)}>Load</button>
                      <button className="link-button danger" onClick={() => persistScenarios(scenarios.filter((x) => x.id !== s.id))}>✕</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}

      <article className="glass-panel tool-panel">
        <div className="scorecard-head">
          <p className="section-label">Amortization schedule</p>
          <button className="secondary-button" onClick={() => setShowSchedule((v) => !v)}>{showSchedule ? "Hide" : "Show"}</button>
        </div>
        {showSchedule && (
          <>
            <div className="doc-toggle" role="group" aria-label="Schedule view">
              {(["year", "month"] as const).map((v) => (
                <button key={v} className={scheduleView === v ? "doc-tab active" : "doc-tab"} onClick={() => setScheduleView(v)}>{v === "year" ? "By year" : "By month"}</button>
              ))}
            </div>
            <div className="table-scroll table-scroll-tall">
              <table className="data-table">
                <thead><tr><th>{scheduleView === "year" ? "Year" : "Month"}</th><th>Payment</th><th>Principal</th><th>Interest</th><th>Balance</th></tr></thead>
                <tbody>
                  {schedule.map((r) => (
                    <tr key={r.period}>
                      <td>{r.period}</td>
                      <td>{usd(r.payment)}</td>
                      <td>{usd(r.principal)}</td>
                      <td>{usd(r.interest)}</td>
                      <td>{usd(r.balance)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </article>

      <article className="glass-panel tool-panel">
        <p className="section-label">Cash-flow check (optional)</p>
        <div className="tool-form">
          <ToolField label="Cash on hand" value={cash} onChange={setCash} prefix="$" placeholder="e.g. 20000" />
          <ToolField label="Monthly revenue" value={revenue} onChange={setRevenue} prefix="$" placeholder="e.g. 18000" />
          <ToolField label="Monthly expenses" value={expenses} onChange={setExpenses} prefix="$" placeholder="e.g. 12000" />
        </div>
        {showCashFlow ? (
          <div className="tool-results">
            <div className={netMonthly >= 0 ? "result-tile positive" : "result-tile negative"}>
              <span>Monthly cash flow after payment</span>
              <strong>{netMonthly >= 0 ? "+" : "−"}{usd(Math.abs(netMonthly))}</strong>
            </div>
            <div className="result-tile">
              <span>Runway</span>
              <strong>{netMonthly >= 0 ? "Cash-flow positive" : runway > 0 ? `${runway} mo` : "—"}</strong>
            </div>
          </div>
        ) : (
          <p className="tool-hint">Add your revenue and expenses to see whether this loan is comfortable month to month.</p>
        )}
      </article>
    </div>
  );
}

// ---- Business Health Scorecard ----
const scorecardSections: { key: string; label: string; tip: string; items: string[] }[] = [
  {
    key: "marketing",
    label: "Marketing & Brand",
    tip: "Pick one channel and show up consistently for 90 days. Ask happy clients for a review or a Pitch spotlight at the next Mingle.",
    items: [
      "We have a clear, repeatable way to attract new customers.",
      "Our brand and message are consistent across our website and socials.",
      "We know which marketing brings the best return."
    ]
  },
  {
    key: "finance",
    label: "Finances & Cash",
    tip: "Build a simple 90-day cash forecast and review it monthly. Know your break-even number cold.",
    items: [
      "We track revenue, expenses, and profit every month.",
      "We have enough cash reserve to handle a slow month.",
      "Our pricing reliably covers costs and leaves healthy margin."
    ]
  },
  {
    key: "sales",
    label: "Sales & Referrals",
    tip: "Give referrals first — the club rewards givers. Set a weekly target for referrals given and follow-ups made.",
    items: [
      "We have a dependable pipeline of new leads.",
      "We follow up on every lead and referral promptly.",
      "We actively give and receive referrals through our community."
    ]
  },
  {
    key: "operations",
    label: "Operations & Team",
    tip: "Document your top 3 recurring tasks so the business runs without you in the room.",
    items: [
      "Our core processes are documented, not just in our heads.",
      "The business can run for a few days without the owner.",
      "We have the right tools and people for current demand."
    ]
  }
];

type ScoreSnapshot = { id: string; date: string; overall: number; sections: { key: string; label: string; pct: number }[] };

function HealthScorecardTool() {
  const STORE_KEY = TOOL_KEYS.scorecard;
  const HISTORY_KEY = TOOL_KEYS.scorecardHistory;
  const [answers, setAnswers] = useState<Record<string, number>>(() => loadTool(STORE_KEY, {}));
  const [history, setHistory] = useState<ScoreSnapshot[]>(() => loadTool<ScoreSnapshot[]>(HISTORY_KEY, []));

  function setAnswer(id: string, value: number) {
    setAnswers((prev) => {
      const next = { ...prev, [id]: value };
      saveTool(STORE_KEY, next);
      return next;
    });
  }

  const sectionScores = scorecardSections.map((section) => {
    const values = section.items.map((_, i) => answers[`${section.key}-${i}`] ?? 3);
    const avg = values.reduce((a, b) => a + b, 0) / values.length;
    return { ...section, pct: Math.round((avg / 5) * 100) };
  });
  const overall = Math.round(sectionScores.reduce((sum, s) => sum + s.pct, 0) / sectionScores.length);
  const weakest = [...sectionScores].sort((a, b) => a.pct - b.pct)[0];
  const band = overall >= 80 ? "Thriving" : overall >= 60 ? "Solid, with room to grow" : overall >= 40 ? "Needs attention" : "At risk";

  function persistHistory(next: ScoreSnapshot[]) {
    setHistory(next);
    saveTool(HISTORY_KEY, next);
  }
  function saveAssessment() {
    const snap: ScoreSnapshot = {
      id: `sc-${Date.now()}`,
      date: new Date().toISOString().slice(0, 10),
      overall,
      sections: sectionScores.map((s) => ({ key: s.key, label: s.label, pct: s.pct }))
    };
    persistHistory([...history, snap]);
  }

  const prev = history.length > 0 ? history[history.length - 1] : null;
  const delta = prev ? overall - prev.overall : null;
  const maxBar = Math.max(100, ...history.map((h) => h.overall));

  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel">
        <div className="scorecard-summary">
          <div className="scorecard-gauge" style={{ ["--pct" as string]: `${overall}%` }}>
            <span><strong>{overall}</strong><small>/100</small></span>
          </div>
          <div>
            <p className="section-label">Overall health</p>
            <h4 className="scorecard-band">{band}{delta !== null && delta !== 0 && <span className={delta > 0 ? "score-delta up" : "score-delta down"}>{delta > 0 ? "▲" : "▼"} {Math.abs(delta)} since last</span>}</h4>
            <p className="tool-hint">Rate each statement from 1 (strongly disagree) to 5 (strongly agree). Your answers save on this device.</p>
          </div>
        </div>
        <div className="tool-detail-actions">
          <button className="primary-button" onClick={saveAssessment}>Save this assessment</button>
        </div>
      </article>

      {history.length > 0 && (
        <article className="glass-panel tool-panel">
          <p className="section-label">Score trend</p>
          <div className="score-trend">
            {history.slice(-12).map((h) => (
              <div className="score-bar-col" key={h.id} title={`${h.date}: ${h.overall}`}>
                <div className="score-bar" style={{ height: `${(h.overall / maxBar) * 100}%` }}><span>{h.overall}</span></div>
                <small>{h.date.slice(5)}</small>
              </div>
            ))}
          </div>
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Date</th><th>Overall</th>{scorecardSections.map((s) => <th key={s.key}>{s.label.split(" ")[0]}</th>)}<th></th></tr></thead>
              <tbody>
                {[...history].reverse().map((h) => (
                  <tr key={h.id}>
                    <td>{h.date}</td>
                    <td><strong>{h.overall}</strong></td>
                    {scorecardSections.map((s) => <td key={s.key}>{h.sections.find((x) => x.key === s.key)?.pct ?? "—"}</td>)}
                    <td className="table-actions"><button className="link-button danger" onClick={() => persistHistory(history.filter((x) => x.id !== h.id))}>✕</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
      )}

      {scorecardSections.map((section, si) => {
        const score = sectionScores[si];
        return (
          <article className="glass-panel tool-panel" key={section.key}>
            <div className="scorecard-head">
              <p className="section-label">{section.label}</p>
              <span className="scorecard-pct">{score.pct}%</span>
            </div>
            <div className="scorecard-bar"><span style={{ width: `${score.pct}%` }} /></div>
            {section.items.map((item, i) => {
              const id = `${section.key}-${i}`;
              const current = answers[id] ?? 3;
              return (
                <div className="scorecard-item" key={id}>
                  <span>{item}</span>
                  <div className="rating" role="group" aria-label={item}>
                    {[1, 2, 3, 4, 5].map((n) => (
                      <button
                        key={n}
                        className={current === n ? "rating-dot active" : "rating-dot"}
                        onClick={() => setAnswer(id, n)}
                        aria-label={`${n} of 5`}
                        aria-pressed={current === n}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                </div>
              );
            })}
          </article>
        );
      })}

      <article className="glass-panel tool-panel">
        <p className="section-label">Your focus area</p>
        <h4 style={{ margin: "2px 0 4px" }}>{weakest.label} — {weakest.pct}%</h4>
        <p className="tool-hint">{weakest.tip}</p>
      </article>
    </div>
  );
}

// ---- Goal & KPI Tracker ----
type GoalCheckin = { date: string; value: number };
type Goal = { id: string; label: string; unit: string; current: number; target: number; deadline: string; checkins: GoalCheckin[] };

function normalizeGoal(raw: Partial<Goal>): Goal {
  return {
    id: raw.id ?? `goal-${Date.now()}`,
    label: raw.label ?? "",
    unit: raw.unit ?? "",
    current: raw.current ?? 0,
    target: raw.target ?? 0,
    deadline: raw.deadline ?? "",
    checkins: Array.isArray(raw.checkins) ? raw.checkins : []
  };
}

function GoalKpiTool() {
  const STORE_KEY = TOOL_KEYS.goals;
  const today = new Date().toISOString().slice(0, 10);
  const [goals, setGoals] = useState<Goal[]>(() => loadTool<Partial<Goal>[]>(STORE_KEY, []).map(normalizeGoal));
  const [label, setLabel] = useState("");
  const [target, setTarget] = useState("");
  const [unit, setUnit] = useState("");
  const [deadline, setDeadline] = useState("");

  function persist(next: Goal[]) {
    setGoals(next);
    saveTool(STORE_KEY, next);
  }
  function addGoal() {
    if (!label.trim() || toNum(target) <= 0) return;
    persist([...goals, normalizeGoal({ id: `goal-${Date.now()}`, label: label.trim(), unit: unit.trim(), current: 0, target: toNum(target), deadline })]);
    setLabel(""); setTarget(""); setUnit(""); setDeadline("");
  }
  function updateCurrent(id: string, value: string) {
    persist(goals.map((g) => (g.id === id ? { ...g, current: toNum(value) } : g)));
  }
  function logCheckin(id: string) {
    persist(goals.map((g) => {
      if (g.id !== id) return g;
      const checkins = [...g.checkins.filter((c) => c.date !== today), { date: today, value: g.current }].sort((a, b) => a.date.localeCompare(b.date));
      return { ...g, checkins };
    }));
  }
  function removeGoal(id: string) {
    persist(goals.filter((g) => g.id !== id));
  }

  const active = goals.filter((g) => g.current < g.target).length;
  const hit = goals.filter((g) => g.target > 0 && g.current >= g.target).length;

  return (
    <div className="tool-body">
      {goals.length > 0 && (
        <article className="glass-panel tool-panel">
          <div className="tool-metric-grid">
            <div className="tool-metric"><strong>{goals.length}</strong><span>Goals</span></div>
            <div className="tool-metric"><strong>{active}</strong><span>In progress</span></div>
            <div className="tool-metric"><strong>{hit}</strong><span>Reached</span></div>
          </div>
        </article>
      )}

      <article className="glass-panel tool-panel">
        <p className="section-label">Add a goal or KPI</p>
        <div className="tool-form">
          <label className="tool-field"><span>Goal</span><span className="tool-input-wrap"><input value={label} placeholder="e.g. New clients this quarter" onChange={(e) => setLabel(e.target.value)} /></span></label>
          <ToolField label="Target" value={target} onChange={setTarget} placeholder="e.g. 20" />
          <label className="tool-field"><span>Unit (optional)</span><span className="tool-input-wrap"><input value={unit} placeholder="clients, $, calls…" onChange={(e) => setUnit(e.target.value)} /></span></label>
          <label className="tool-field"><span>Deadline (optional)</span><span className="tool-input-wrap"><input type="date" value={deadline} onChange={(e) => setDeadline(e.target.value)} /></span></label>
        </div>
        <div className="tool-detail-actions">
          <button className="primary-button" onClick={addGoal}>Add goal</button>
        </div>
      </article>

      {goals.length === 0 ? (
        <article className="glass-panel tool-panel">
          <p className="tool-hint">No goals yet. Add your first target above — it saves on this device so it's here when you come back.</p>
        </article>
      ) : (
        goals.map((goal) => {
          const pct = goal.target > 0 ? Math.min(100, Math.round((goal.current / goal.target) * 100)) : 0;
          const dl = goal.deadline ? Math.round((new Date(goal.deadline + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime()) / 86400000) : null;
          const maxV = Math.max(goal.target, ...goal.checkins.map((c) => c.value));
          return (
            <article className="glass-panel tool-panel goal-row" key={goal.id}>
              <div className="goal-head">
                <div>
                  <h4>{goal.label}</h4>
                  <span className="tool-hint">{goal.current.toLocaleString()} of {goal.target.toLocaleString()} {goal.unit}{goal.deadline ? ` · ${dl! < 0 ? `${Math.abs(dl!)}d overdue` : dl === 0 ? "due today" : `${dl}d left`}` : ""}</span>
                </div>
                <span className={pct >= 100 ? "goal-pct done" : "goal-pct"}>{pct}%</span>
              </div>
              <div className="scorecard-bar"><span style={{ width: `${pct}%` }} /></div>
              <div className="goal-controls">
                <label className="tool-field goal-update">
                  <span>Update progress</span>
                  <span className="tool-input-wrap">
                    <input type="number" min="0" step="any" value={String(goal.current)} onChange={(e) => updateCurrent(goal.id, e.target.value)} />
                    {goal.unit && <span className="tool-affix suffix">{goal.unit}</span>}
                  </span>
                </label>
                <button className="secondary-button" onClick={() => logCheckin(goal.id)}>Log check-in</button>
                <button className="secondary-button crm-danger" onClick={() => removeGoal(goal.id)}>Remove</button>
              </div>
              {goal.checkins.length > 0 && (
                <div className="goal-history">
                  <div className="score-trend goal-trend">
                    {goal.checkins.slice(-10).map((c) => (
                      <div className="score-bar-col" key={c.date} title={`${c.date}: ${c.value}`}>
                        <div className="score-bar" style={{ height: `${maxV > 0 ? Math.max(6, (c.value / maxV) * 100) : 6}%` }}><span>{c.value}</span></div>
                        <small>{c.date.slice(5)}</small>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </article>
          );
        })
      )}
    </div>
  );
}

// ---- Invoice & Quote Generator (full: saved docs, statuses, dashboard) ----
type InvoiceItem = { id: string; desc: string; qty: string; rate: string };
type InvoiceProfile = { fromName: string; fromContact: string };
type InvoiceStatus = "draft" | "sent" | "paid";
const invoiceStatuses: { key: InvoiceStatus; label: string }[] = [
  { key: "draft", label: "Draft" },
  { key: "sent", label: "Sent" },
  { key: "paid", label: "Paid" }
];
type SavedInvoice = {
  id: string;
  docType: "Invoice" | "Quote";
  number: string;
  date: string;
  dueDate: string;
  fromName: string;
  fromContact: string;
  toName: string;
  toContact: string;
  items: InvoiceItem[];
  taxRate: string;
  notes: string;
  status: InvoiceStatus;
  createdAt: number;
};
type InvoiceStore = { profile: InvoiceProfile; nextNumber: number; docs: SavedInvoice[] };

function invoiceTotals(doc: SavedInvoice) {
  const subtotal = doc.items.reduce((s, it) => s + toNum(it.qty) * toNum(it.rate), 0);
  const tax = subtotal * (toNum(doc.taxRate) / 100);
  return { subtotal, tax, total: subtotal + tax };
}

function InvoiceQuoteTool({ currentMember, currentBusiness }: { currentMember?: Member; currentBusiness?: Business }) {
  const STORE_KEY = TOOL_KEYS.invoice;
  const today = new Date().toISOString().slice(0, 10);

  const [store, setStore] = useState<InvoiceStore>(() => {
    const raw = loadTool<Partial<InvoiceStore> & Partial<InvoiceProfile> & { number?: string }>(STORE_KEY, {});
    if (Array.isArray(raw.docs) && raw.profile) return raw as InvoiceStore;
    const defaultContact = [currentBusiness?.address, currentBusiness?.city, currentMember?.email, currentMember?.phone].filter(Boolean).join(" · ");
    return {
      profile: { fromName: raw.fromName ?? currentBusiness?.name ?? "", fromContact: raw.fromContact ?? defaultContact },
      nextNumber: raw.number ? parseInt(raw.number, 10) || 1001 : 1001,
      docs: []
    };
  });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [statusFilter, setStatusFilter] = useState<"all" | InvoiceStatus>("all");
  const [search, setSearch] = useState("");

  function persist(next: InvoiceStore) {
    setStore(next);
    saveTool(STORE_KEY, next);
  }
  function newDoc(docType: "Invoice" | "Quote") {
    const num = docType === "Quote" ? `Q${store.nextNumber}` : String(store.nextNumber);
    const doc: SavedInvoice = {
      id: `inv-${Date.now()}`,
      docType,
      number: num,
      date: today,
      dueDate: "",
      fromName: store.profile.fromName,
      fromContact: store.profile.fromContact,
      toName: "",
      toContact: "",
      items: [{ id: "i1", desc: "", qty: "1", rate: "" }],
      taxRate: "",
      notes: "",
      status: "draft",
      createdAt: Date.now()
    };
    persist({ ...store, nextNumber: store.nextNumber + 1, docs: [doc, ...store.docs] });
    setEditingId(doc.id);
  }
  function updateDoc(id: string, patch: Partial<SavedInvoice>, alsoProfile = false) {
    persist({
      ...store,
      profile: alsoProfile
        ? { fromName: patch.fromName ?? store.profile.fromName, fromContact: patch.fromContact ?? store.profile.fromContact }
        : store.profile,
      docs: store.docs.map((d) => {
        if (d.id !== id) return d;
        const updated = { ...d, ...patch };
        return updated.status !== "draft" && invoiceReadinessError(updated) ? { ...updated, status: "draft" as const } : updated;
      })
    });
  }
  function deleteDoc(id: string) {
    persist({ ...store, docs: store.docs.filter((d) => d.id !== id) });
    if (editingId === id) setEditingId(null);
  }

  const editing = store.docs.find((d) => d.id === editingId) ?? null;

  // ---- Editor view ----
  if (editing) {
    const { subtotal, tax, total } = invoiceTotals(editing);
    const readinessError = invoiceReadinessError(editing);
    const setItems = (items: InvoiceItem[]) => updateDoc(editing.id, { items });
    return (
      <div className="tool-body">
        <button className="tool-back no-print" onClick={() => setEditingId(null)}>← All documents</button>

        <article className="glass-panel tool-panel no-print">
          <div className="scorecard-head">
            <p className="section-label">{editing.docType} {editing.number}</p>
            <div className="crm-stage-row">
              {invoiceStatuses.map((s) => (
                <button key={s.key} className={editing.status === s.key ? `crm-stage-pick active inv-status-${s.key}` : "crm-stage-pick"} disabled={s.key !== "draft" && Boolean(readinessError)} aria-pressed={editing.status === s.key} onClick={() => { if (s.key === "draft" || !invoiceReadinessError(editing)) updateDoc(editing.id, { status: s.key }); }}>{s.key === "draft" ? "Mark as draft" : s.key === "sent" ? "Mark as sent" : "Mark as paid"}</button>
              ))}
            </div>
          </div>
          <p className="tool-hint">Changes save automatically on this device. Incomplete documents are kept as drafts. Marking a document sent only updates its status; download it and send it to your client separately.</p>
          {readinessError && <p className="form-feedback" role="status">{readinessError}</p>}
          <div className="tool-form">
            <label className="tool-field"><span>From (your business)</span><span className="tool-input-wrap"><input value={editing.fromName} onChange={(e) => updateDoc(editing.id, { fromName: e.target.value }, true)} /></span></label>
            <label className="tool-field"><span>Your contact</span><span className="tool-input-wrap"><input value={editing.fromContact} onChange={(e) => updateDoc(editing.id, { fromContact: e.target.value }, true)} /></span></label>
            <label className="tool-field"><span>Bill to</span><span className="tool-input-wrap"><input value={editing.toName} placeholder="Client name" onChange={(e) => updateDoc(editing.id, { toName: e.target.value })} /></span></label>
            <label className="tool-field"><span>Client contact</span><span className="tool-input-wrap"><input value={editing.toContact} placeholder="Email / address" onChange={(e) => updateDoc(editing.id, { toContact: e.target.value })} /></span></label>
            <label className="tool-field"><span>{editing.docType} #</span><span className="tool-input-wrap"><input value={editing.number} onChange={(e) => updateDoc(editing.id, { number: e.target.value })} /></span></label>
            <label className="tool-field"><span>Date</span><span className="tool-input-wrap"><input type="date" value={editing.date} onChange={(e) => updateDoc(editing.id, { date: e.target.value })} /></span></label>
            <label className="tool-field"><span>Due date</span><span className="tool-input-wrap"><input type="date" value={editing.dueDate} onChange={(e) => updateDoc(editing.id, { dueDate: e.target.value })} /></span></label>
            <label className="tool-field"><span>Tax rate</span><span className="tool-input-wrap"><input type="number" min="0" step="any" value={editing.taxRate} onChange={(e) => updateDoc(editing.id, { taxRate: e.target.value })} /><span className="tool-affix suffix">%</span></span></label>
          </div>
        </article>

        <article className="glass-panel tool-panel no-print">
          <p className="section-label">Line items</p>
          <div className="invoice-items">
            {editing.items.map((it) => (
              <div className="invoice-item-row" key={it.id}>
                <label className="ii-desc">Description<input value={it.desc} placeholder="Description" onChange={(e) => setItems(editing.items.map((x) => x.id === it.id ? { ...x, desc: e.target.value } : x))} /></label>
                <label>Quantity<input className="ii-num" type="number" min="0" step="any" value={it.qty} placeholder="Qty" onChange={(e) => setItems(editing.items.map((x) => x.id === it.id ? { ...x, qty: e.target.value } : x))} /></label>
                <label>Rate ($)<input className="ii-num" type="number" min="0" step="any" value={it.rate} placeholder="Rate" onChange={(e) => setItems(editing.items.map((x) => x.id === it.id ? { ...x, rate: e.target.value } : x))} /></label>
                <span className="ii-amt">{usd(toNum(it.qty) * toNum(it.rate))}</span>
                <button className="ii-remove" onClick={() => setItems(editing.items.length > 1 ? editing.items.filter((x) => x.id !== it.id) : editing.items)} aria-label="Remove line">×</button>
              </div>
            ))}
          </div>
          <div className="tool-detail-actions">
            <button className="secondary-button" onClick={() => setItems([...editing.items, { id: `i${Date.now()}`, desc: "", qty: "1", rate: "" }])}>+ Add line</button>
          </div>
          <label className="tool-field"><span>Notes / terms</span><span className="tool-input-wrap"><input value={editing.notes} placeholder="Payment due in 30 days…" onChange={(e) => updateDoc(editing.id, { notes: e.target.value })} /></span></label>
        </article>

        <article className="glass-panel tool-panel tool-print" id="invoice-print">
          <div className="invoice-doc">
            <div className="invoice-doc-head">
              <div>
                <h3>{editing.docType}</h3>
                <p>#{editing.number} · {editing.date}{editing.dueDate ? ` · due ${editing.dueDate}` : ""}</p>
              </div>
              <div className="invoice-from">
                <strong>{editing.fromName || "Your business"}</strong>
                <span>{editing.fromContact}</span>
              </div>
            </div>
            <div className="invoice-billto">
              <small>BILL TO</small>
              <strong>{editing.toName || "Client"}</strong>
              <span>{editing.toContact}</span>
            </div>
            <table className="invoice-table">
              <thead><tr><th>Description</th><th>Qty</th><th>Rate</th><th>Amount</th></tr></thead>
              <tbody>
                {editing.items.map((it) => (
                  <tr key={it.id}>
                    <td>{it.desc || "—"}</td>
                    <td>{toNum(it.qty) || 0}</td>
                    <td>{usd(toNum(it.rate))}</td>
                    <td>{usd(toNum(it.qty) * toNum(it.rate))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="invoice-totals">
              <div><span>Subtotal</span><strong>{usd(subtotal)}</strong></div>
              {toNum(editing.taxRate) > 0 && <div><span>Tax ({toNum(editing.taxRate)}%)</span><strong>{usd(tax)}</strong></div>}
              <div className="invoice-grand"><span>Total</span><strong>{usd(total)}</strong></div>
            </div>
            {editing.notes && <p className="invoice-notes">{editing.notes}</p>}
          </div>
        </article>

        <div className="tool-detail-actions no-print">
          <button className="primary-button" onClick={() => window.print()}>Print / Save PDF</button>
          <button className="secondary-button crm-danger" onClick={() => deleteDoc(editing.id)}>Delete</button>
        </div>
      </div>
    );
  }

  // ---- List / dashboard view ----
  const q = search.trim().toLowerCase();
  const visible = store.docs
    .filter((d) => statusFilter === "all" || d.status === statusFilter)
    .filter((d) => !q || `${d.number} ${d.toName} ${d.notes}`.toLowerCase().includes(q));
  const outstanding = store.docs.filter((d) => d.docType === "Invoice" && d.status === "sent").reduce((s, d) => s + invoiceTotals(d).total, 0);
  const paid = store.docs.filter((d) => d.status === "paid").reduce((s, d) => s + invoiceTotals(d).total, 0);
  const draftCount = store.docs.filter((d) => d.status === "draft").length;

  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel">
        <div className="tool-metric-grid">
          <div className="tool-metric"><strong>{store.docs.length}</strong><span>Documents</span></div>
          <div className="tool-metric"><strong>{usd(outstanding)}</strong><span>Outstanding</span></div>
          <div className="tool-metric"><strong>{usd(paid)}</strong><span>Paid</span></div>
          <div className="tool-metric"><strong>{draftCount}</strong><span>Drafts</span></div>
        </div>
      </article>

      <div className="tools-toolbar">
        <div className="tools-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" /></svg>
          <input value={search} placeholder="Search documents…" onChange={(e) => setSearch(e.target.value)} aria-label="Search documents" />
          {search && <button className="tools-search-clear" onClick={() => setSearch("")} aria-label="Clear">×</button>}
        </div>
        <button className="primary-button" onClick={() => newDoc("Invoice")}>+ New invoice</button>
        <button className="secondary-button" onClick={() => newDoc("Quote")}>+ New quote</button>
      </div>

      <div className="tools-filters">
        <button className={statusFilter === "all" ? "tool-chip active" : "tool-chip"} onClick={() => setStatusFilter("all")}>All</button>
        {invoiceStatuses.map((s) => (
          <button key={s.key} className={statusFilter === s.key ? "tool-chip active" : "tool-chip"} onClick={() => setStatusFilter(s.key)}>{s.label}</button>
        ))}
      </div>

      {visible.length === 0 ? (
        <article className="glass-panel tool-panel">
          <p className="tool-hint">{store.docs.length === 0 ? "No documents yet. Create your first invoice or quote — they save on this device, track their status, and are ready to print or PDF." : "No documents match your search or filter."}</p>
        </article>
      ) : (
        visible.map((d) => {
          const { total } = invoiceTotals(d);
          const overdue = d.docType === "Invoice" && d.status === "sent" && d.dueDate && d.dueDate < today;
          return (
            <button className="glass-panel tool-panel crm-card" key={d.id} onClick={() => setEditingId(d.id)}>
              <div className="crm-head">
                <div className="crm-head-main">
                  <div>
                    <h4>{d.docType} {d.number}{d.toName && <span className="crm-company"> · {d.toName}</span>}</h4>
                    <span className="tool-hint">{d.date}{d.dueDate ? ` · due ${d.dueDate}` : ""}</span>
                  </div>
                </div>
                <span className={overdue ? "crm-stage-badge inv-status-overdue" : `crm-stage-badge inv-status-${d.status}`}>{overdue ? "Overdue" : invoiceStatuses.find((s) => s.key === d.status)?.label}</span>
              </div>
              <div className="crm-card-foot">
                <strong className="inv-total">{usd(total)}</strong>
                <span className="crm-open">Open →</span>
              </div>
            </button>
          );
        })
      )}
    </div>
  );
}

// ---- Break-even & Margin One-Pager ----
function BreakEvenTool({ currentBusiness }: { currentBusiness?: Business }) {
  const [fixed, setFixed] = useState("4000");
  const [price, setPrice] = useState("100");
  const [variable, setVariable] = useState("40");
  const [targetProfit, setTargetProfit] = useState("");

  const priceNum = toNum(price);
  const cm = priceNum - toNum(variable);
  const cmPct = priceNum > 0 ? (cm / priceNum) * 100 : 0;
  const beUnits = cm > 0 ? Math.ceil(toNum(fixed) / cm) : 0;
  const beRevenue = beUnits * priceNum;
  const targetUnits = cm > 0 ? Math.ceil((toNum(fixed) + toNum(targetProfit)) / cm) : 0;

  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel">
        <p className="section-label">Your numbers</p>
        <div className="tool-form">
          <ToolField label="Fixed costs / month" value={fixed} onChange={setFixed} prefix="$" />
          <ToolField label="Price per unit" value={price} onChange={setPrice} prefix="$" />
          <ToolField label="Variable cost per unit" value={variable} onChange={setVariable} prefix="$" />
          <ToolField label="Target monthly profit (optional)" value={targetProfit} onChange={setTargetProfit} prefix="$" />
        </div>
      </article>

      <article className="glass-panel tool-panel tool-print" id="breakeven-print">
        <div className="invoice-doc-head">
          <div>
            <h3>Break-even one-pager</h3>
            <p>{currentBusiness?.name || "Your business"} · {new Date().toISOString().slice(0, 10)}</p>
          </div>
        </div>
        <div className="tool-results">
          <div className="result-tile accent"><span>Break-even units / mo</span><strong>{cm > 0 ? beUnits.toLocaleString() : "—"}</strong></div>
          <div className="result-tile"><span>Break-even revenue / mo</span><strong>{cm > 0 ? usd(beRevenue) : "—"}</strong></div>
          <div className="result-tile"><span>Contribution margin / unit</span><strong>{usd(cm)}</strong></div>
        </div>
        <div className="tool-results" style={{ marginTop: 12 }}>
          <div className="result-tile"><span>Contribution margin %</span><strong>{cm > 0 ? `${Math.round(cmPct)}%` : "—"}</strong></div>
          {toNum(targetProfit) > 0 && (
            <div className="result-tile positive"><span>Units for target profit</span><strong>{cm > 0 ? targetUnits.toLocaleString() : "—"}</strong></div>
          )}
        </div>
        <p className="tool-hint">Contribution margin = price − variable cost. Break-even units = fixed costs ÷ contribution margin. Below the break-even you run at a loss; above it, each unit adds {usd(cm)} of profit.</p>
        {cm > 0 && (
          <>
            <p className="section-label" style={{ marginTop: 4 }}>Profit at different volumes</p>
            <div className="table-scroll">
              <table className="data-table">
                <thead><tr><th>Units / mo</th><th>Revenue</th><th>Total cost</th><th>Profit</th></tr></thead>
                <tbody>
                  {[0.5, 0.75, 1, 1.5, 2, 3].map((mult) => {
                    const units = Math.round(beUnits * mult) || 0;
                    const revenue = units * priceNum;
                    const totalCost = toNum(fixed) + units * toNum(variable);
                    const profit = revenue - totalCost;
                    return (
                      <tr key={mult}>
                        <td>{units.toLocaleString()}{mult === 1 ? " (break-even)" : ""}</td>
                        <td>{usd(revenue)}</td>
                        <td>{usd(totalCost)}</td>
                        <td style={{ color: profit >= 0 ? "#3ecf8e" : "var(--coral)" }}>{profit >= 0 ? usd(profit) : `−${usd(-profit)}`}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </article>
      <div className="tool-detail-actions no-print">
        <button className="primary-button" onClick={() => window.print()}>Print / Save PDF</button>
      </div>
    </div>
  );
}

// ---- Marketing Content Generator (template-only) ----
// NOTE (feature request): this is a template engine. The AI upgrade path is to
// swap buildDrafts() for a call to an LLM (e.g. Claude) using the same inputs
// as the prompt. The in-tool "Request AI drafts" button files that request via
// support so members can signal demand. See onRequestAi.
type ContentKind = "social" | "email" | "promo" | "event" | "referral";
const contentKinds: { key: ContentKind; label: string }[] = [
  { key: "social", label: "Social post" },
  { key: "email", label: "Email blurb" },
  { key: "promo", label: "Promo / offer" },
  { key: "event", label: "Event invite" },
  { key: "referral", label: "Referral ask" }
];

function buildDrafts(kind: ContentKind, biz: string, topic: string, tone: string): string[] {
  const b = biz.trim() || "our business";
  const t = topic.trim() || "what we do";
  const toneTag = tone.trim() ? ` (${tone.trim()} tone)` : "";
  switch (kind) {
    case "social":
      return [
        `📣 ${t} is what we do best at ${b}. Ready to see the difference? Send us a message today.${toneTag}`,
        `At ${b}, we help our community get more from ${t}. Here's one tip you can use this week 👇 — and if you want the full version, reach out.`,
        `Proud to serve our neighbors at ${b}. Whether it's ${t} or a question you've been sitting on, we're here. Comment or DM us.`
      ];
    case "email":
      return [
        `Subject: A quick note from ${b}\n\nHi there,\n\nWe wanted to share how ${b} can help with ${t}. If now's a good time to talk, just reply to this email and we'll set something up.\n\nTalk soon,\n${b}`,
        `Subject: Can we help with ${t}?\n\nHello,\n\nMany of our clients come to us for ${t} — and leave with one less thing to worry about. If that sounds useful, we'd love to help.\n\nBest,\n${b}`
      ];
    case "promo":
      return [
        `🎉 Limited-time offer from ${b}: ask us about ${t} this month and get our best rate of the season. Mention this post when you reach out!`,
        `New at ${b}: ${t}, done right. Book by the end of the month and we'll take care of the rest. Spots are limited — reach out today.`
      ];
    case "event":
      return [
        `You're invited! ${b} is hosting a get-together about ${t}. Come for the conversation, stay for the connections. RSVP and bring a fellow business owner.`,
        `Save the date 🗓️ — ${b} is putting on an event around ${t}. Great for anyone in our community looking to learn and network. Details and RSVP inside.`
      ];
    case "referral":
      return [
        `Quick ask for my business network: if you know someone who needs ${t}, ${b} would love an introduction. I promise to take great care of them — and I'll return the favor.`,
        `The best compliment is a referral. If ${b} has helped you with ${t}, sending a friend our way means the world. Thank you for thinking of us!`
      ];
    default:
      return [];
  }
}

type SavedDraft = { id: string; kind: ContentKind; text: string; date: string };

function MarketingContentTool({ currentBusiness, onRequestAi }: { currentBusiness?: Business; onRequestAi: () => void }) {
  const STORE_KEY = TOOL_KEYS.marketing;
  const [kind, setKind] = useState<ContentKind>("social");
  const [biz, setBiz] = useState(currentBusiness?.name ?? "");
  const [topic, setTopic] = useState(currentBusiness?.servicesOffered?.split(",")[0]?.trim() ?? "");
  const [tone, setTone] = useState("");
  const [drafts, setDrafts] = useState<string[]>([]);
  const [copied, setCopied] = useState<number | null>(null);
  const [saved, setSaved] = useState<SavedDraft[]>(() => loadTool<SavedDraft[]>(STORE_KEY, []));

  function generate() {
    setDrafts(buildDrafts(kind, biz, topic, tone));
    setCopied(null);
  }
  async function copy(text: string, index: number) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(index);
      window.setTimeout(() => setCopied((c) => (c === index ? null : c)), 1500);
    } catch {
      // clipboard blocked — the member can still select and copy manually
    }
  }
  function persistSaved(next: SavedDraft[]) {
    setSaved(next);
    saveTool(STORE_KEY, next);
  }
  function saveDraft(text: string) {
    if (saved.some((s) => s.text === text)) return;
    persistSaved([{ id: `d-${Date.now()}`, kind, text, date: new Date().toISOString().slice(0, 10) }, ...saved]);
  }

  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel ai-request no-print">
        <div>
          <p className="section-label">Planned: AI-written drafts</p>
          <p className="tool-hint">These drafts come from proven templates today. Want AI to write them in your own voice from a sentence or two? Let us know and we'll prioritize it.</p>
        </div>
        <button className="secondary-button" onClick={onRequestAi}>Request AI drafts</button>
      </article>

      <article className="glass-panel tool-panel">
        <p className="section-label">What do you need?</p>
        <div className="tools-filters">
          {contentKinds.map((c) => (
            <button key={c.key} className={kind === c.key ? "tool-chip active" : "tool-chip"} onClick={() => setKind(c.key)}>{c.label}</button>
          ))}
        </div>
        <div className="tool-form">
          <label className="tool-field"><span>Your business</span><span className="tool-input-wrap"><input value={biz} onChange={(e) => setBiz(e.target.value)} /></span></label>
          <label className="tool-field"><span>Topic / offer</span><span className="tool-input-wrap"><input value={topic} placeholder="e.g. tax planning, spring tune-ups" onChange={(e) => setTopic(e.target.value)} /></span></label>
          <label className="tool-field"><span>Tone (optional)</span><span className="tool-input-wrap"><input value={tone} placeholder="friendly, professional, bold…" onChange={(e) => setTone(e.target.value)} /></span></label>
        </div>
        <div className="tool-detail-actions">
          <button className="primary-button" onClick={generate}>Generate drafts</button>
        </div>
      </article>

      {drafts.map((draft, i) => (
        <article className="glass-panel tool-panel draft-card" key={i}>
          <p className="draft-text">{draft}</p>
          <div className="tool-detail-actions">
            <button className="secondary-button" onClick={() => copy(draft, i)}>{copied === i ? "Copied ✓" : "Copy"}</button>
            <button className="secondary-button" onClick={() => saveDraft(draft)} disabled={saved.some((s) => s.text === draft)}>{saved.some((s) => s.text === draft) ? "Saved ✓" : "Save"}</button>
          </div>
        </article>
      ))}
      {drafts.length === 0 && (
        <article className="glass-panel tool-panel">
          <p className="tool-hint">Pick a content type, fill in a topic, and hit Generate to get a few ready-to-edit drafts.</p>
        </article>
      )}

      {saved.length > 0 && (
        <article className="glass-panel tool-panel">
          <p className="section-label">Saved drafts ({saved.length})</p>
          <div className="saved-drafts">
            {saved.map((s) => (
              <div className="saved-draft" key={s.id}>
                <div className="saved-draft-meta">
                  <span className="crm-tag">{contentKinds.find((c) => c.key === s.kind)?.label ?? s.kind}</span>
                  <span className="tool-hint">{s.date}</span>
                </div>
                <p className="draft-text">{s.text}</p>
                <div className="tool-detail-actions">
                  <button className="secondary-button" onClick={() => copy(s.text, -1)}>Copy</button>
                  <button className="secondary-button crm-danger" onClick={() => persistSaved(saved.filter((x) => x.id !== s.id))}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </article>
      )}
    </div>
  );
}

// ---- Networking CRM ----
type CrmStage = "new" | "connected" | "nurturing" | "active" | "dormant";
const crmStages: { key: CrmStage; label: string }[] = [
  { key: "new", label: "New" },
  { key: "connected", label: "Connected" },
  { key: "nurturing", label: "Nurturing" },
  { key: "active", label: "Active" },
  { key: "dormant", label: "Dormant" }
];
const crmStageLabel = (stage: CrmStage) => crmStages.find((s) => s.key === stage)?.label ?? stage;

type CrmActivityType = "note" | "call" | "email" | "meeting" | "referral";
const crmActivityMeta: Record<CrmActivityType, { label: string; icon: string }> = {
  note: { label: "Note", icon: "📝" },
  call: { label: "Call", icon: "📞" },
  email: { label: "Email", icon: "✉️" },
  meeting: { label: "Meeting", icon: "🤝" },
  referral: { label: "Referral", icon: "🔁" }
};

type CrmActivity = { id: string; type: CrmActivityType; date: string; text: string };
type CrmContact = {
  id: string;
  name: string;
  company: string;
  title: string;
  email: string;
  phone: string;
  metAt: string;
  tags: string[];
  stage: CrmStage;
  priority: boolean;
  followUp: string; // yyyy-mm-dd
  note: string;
  activities: CrmActivity[];
  createdAt: number;
};

// Normalizes stored records (including the old Lite shape: {name,company,metAt,note,followUp,done}).
function normalizeCrmContact(raw: Partial<CrmContact> & { done?: boolean }): CrmContact {
  return {
    id: raw.id ?? `c-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    name: raw.name ?? "",
    company: raw.company ?? "",
    title: raw.title ?? "",
    email: raw.email ?? "",
    phone: raw.phone ?? "",
    metAt: raw.metAt ?? "",
    tags: Array.isArray(raw.tags) ? raw.tags : [],
    stage: raw.stage ?? (raw.done ? "connected" : "new"),
    priority: Boolean(raw.priority),
    followUp: raw.followUp ?? "",
    note: raw.note ?? "",
    activities: Array.isArray(raw.activities) ? raw.activities : [],
    createdAt: raw.createdAt ?? Date.now()
  };
}

function crmDaysUntil(date: string, today: string) {
  const ms = new Date(date + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime();
  return Math.round(ms / 86400000);
}

function NetworkingCrmTool({ members, businessById }: { members: Member[]; businessById: Map<string, Business> }) {
  const STORE_KEY = TOOL_KEYS.crm;
  const [contacts, setContacts] = useState<CrmContact[]>(() =>
    loadTool<Array<Partial<CrmContact> & { done?: boolean }>>(STORE_KEY, []).map(normalizeCrmContact)
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [stageFilter, setStageFilter] = useState<"all" | CrmStage>("all");
  const [sort, setSort] = useState<"followup" | "recent" | "name">("followup");
  const [showAdd, setShowAdd] = useState(false);

  // Quick-add form
  const [name, setName] = useState("");
  const [company, setCompany] = useState("");
  const [metAt, setMetAt] = useState("");
  const [followUp, setFollowUp] = useState("");
  const [importId, setImportId] = useState("");

  // Activity composer (detail view)
  const [actType, setActType] = useState<CrmActivityType>("note");
  const [actText, setActText] = useState("");
  const [actDate, setActDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [actNext, setActNext] = useState("");

  const today = new Date().toISOString().slice(0, 10);

  function persist(next: CrmContact[]) {
    setContacts(next);
    saveTool(STORE_KEY, next);
  }
  function addContact() {
    if (!name.trim()) return;
    const c = normalizeCrmContact({ name: name.trim(), company: company.trim(), metAt: metAt.trim(), followUp });
    persist([...contacts, c]);
    setName(""); setCompany(""); setMetAt(""); setFollowUp(""); setShowAdd(false);
  }
  function importFromDirectory(memberId: string) {
    const m = members.find((x) => x.id === memberId);
    if (!m) return;
    const biz = businessById.get(m.businessId);
    const c = normalizeCrmContact({
      name: m.name,
      title: m.title,
      company: biz?.name ?? "",
      email: m.email,
      phone: m.phone,
      metAt: "community directory",
      stage: "connected"
    });
    persist([...contacts, c]);
    setImportId("");
  }
  function updateContact(id: string, patch: Partial<CrmContact>) {
    persist(contacts.map((c) => (c.id === id ? { ...c, ...patch } : c)));
  }
  function removeContact(id: string) {
    persist(contacts.filter((c) => c.id !== id));
    if (selectedId === id) setSelectedId(null);
  }
  function addActivity(id: string) {
    if (!actText.trim()) return;
    const activity: CrmActivity = { id: `a-${Date.now()}`, type: actType, date: actDate || today, text: actText.trim() };
    const patch: Partial<CrmContact> = {};
    persist(
      contacts.map((c) => {
        if (c.id !== id) return c;
        return {
          ...c,
          ...patch,
          activities: [activity, ...c.activities],
          followUp: actNext || c.followUp,
          stage: c.stage === "new" ? "connected" : c.stage
        };
      })
    );
    setActText(""); setActNext(""); setActType("note");
  }
  function exportCsv() {
    const headers = ["Name", "Company", "Title", "Email", "Phone", "Stage", "Priority", "Tags", "Follow up", "Met at", "Note"];
    const rows = contacts.map((c) => [
      c.name, c.company, c.title, c.email, c.phone, crmStageLabel(c.stage),
      c.priority ? "Yes" : "", c.tags.join("; "), c.followUp, c.metAt, c.note
    ]);
    const csv = [headers, ...rows]
      .map((r) => r.map((cell) => `"${String(cell).replaceAll('"', '""')}"`).join(","))
      .join("\n");
    try {
      const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a");
      a.href = url;
      a.download = "sbra-contacts.csv";
      a.click();
      URL.revokeObjectURL(url);
    } catch {
      // download blocked — no-op
    }
  }

  const stats = {
    total: contacts.length,
    dueThisWeek: contacts.filter((c) => c.stage !== "dormant" && c.followUp && crmDaysUntil(c.followUp, today) >= 0 && crmDaysUntil(c.followUp, today) <= 7).length,
    overdue: contacts.filter((c) => c.stage !== "dormant" && c.followUp && c.followUp < today).length,
    active: contacts.filter((c) => c.stage === "active").length,
    priority: contacts.filter((c) => c.priority).length
  };

  const q = search.trim().toLowerCase();
  const visible = contacts
    .filter((c) => stageFilter === "all" || c.stage === stageFilter)
    .filter((c) => !q || `${c.name} ${c.company} ${c.title} ${c.tags.join(" ")} ${c.note}`.toLowerCase().includes(q))
    .sort((a, b) => {
      if (a.priority !== b.priority) return a.priority ? -1 : 1;
      if (sort === "name") return a.name.localeCompare(b.name);
      if (sort === "recent") return b.createdAt - a.createdAt;
      // followup: soonest first, blanks last
      if (!a.followUp) return 1;
      if (!b.followUp) return -1;
      return a.followUp.localeCompare(b.followUp);
    });

  const uncontacted = members.filter((m) => !contacts.some((c) => c.email && c.email === m.email));
  const selected = contacts.find((c) => c.id === selectedId) ?? null;

  // ---- Detail view ----
  if (selected) {
    const du = selected.followUp ? crmDaysUntil(selected.followUp, today) : null;
    return (
      <div className="tool-body">
        <button className="tool-back" onClick={() => setSelectedId(null)}>← All contacts</button>

        <article className="glass-panel tool-panel">
          <div className="crm-detail-head">
            <button
              className={selected.priority ? "crm-star on" : "crm-star"}
              onClick={() => updateContact(selected.id, { priority: !selected.priority })}
              aria-label="Toggle priority"
            >★</button>
            <div className="crm-detail-title">
              <input className="crm-name-input" value={selected.name} onChange={(e) => updateContact(selected.id, { name: e.target.value })} placeholder="Name" />
              <div className="crm-inline-fields">
                <input value={selected.title} onChange={(e) => updateContact(selected.id, { title: e.target.value })} placeholder="Title" />
                <input value={selected.company} onChange={(e) => updateContact(selected.id, { company: e.target.value })} placeholder="Company" />
              </div>
            </div>
          </div>
          <div className="crm-stage-row">
            {crmStages.map((s) => (
              <button
                key={s.key}
                className={selected.stage === s.key ? `crm-stage-pick active stage-${s.key}` : "crm-stage-pick"}
                onClick={() => updateContact(selected.id, { stage: s.key })}
              >{s.label}</button>
            ))}
          </div>
        </article>

        <article className="glass-panel tool-panel">
          <p className="section-label">Details</p>
          <div className="tool-form">
            <label className="tool-field"><span>Email</span><span className="tool-input-wrap"><input value={selected.email} onChange={(e) => updateContact(selected.id, { email: e.target.value })} /></span></label>
            <label className="tool-field"><span>Phone</span><span className="tool-input-wrap"><input value={selected.phone} onChange={(e) => updateContact(selected.id, { phone: e.target.value })} /></span></label>
            <label className="tool-field"><span>Met at</span><span className="tool-input-wrap"><input value={selected.metAt} onChange={(e) => updateContact(selected.id, { metAt: e.target.value })} /></span></label>
            <label className="tool-field"><span>Next follow-up</span><span className="tool-input-wrap"><input type="date" value={selected.followUp} onChange={(e) => updateContact(selected.id, { followUp: e.target.value })} /></span></label>
            <label className="tool-field" style={{ gridColumn: "1 / -1" }}><span>Tags (comma-separated)</span><span className="tool-input-wrap"><input value={selected.tags.join(", ")} placeholder="referral partner, prospect, vendor…" onChange={(e) => updateContact(selected.id, { tags: e.target.value.split(",").map((t) => t.trim()).filter(Boolean) })} /></span></label>
            <label className="tool-field" style={{ gridColumn: "1 / -1" }}><span>Quick note</span><span className="tool-input-wrap"><input value={selected.note} placeholder="Key thing to remember" onChange={(e) => updateContact(selected.id, { note: e.target.value })} /></span></label>
          </div>
          {du !== null && (
            <p className={du < 0 ? "crm-followup overdue" : "crm-followup"} style={{ justifySelf: "start" }}>
              {du < 0 ? `Follow-up overdue by ${Math.abs(du)}d` : du === 0 ? "Follow up today" : `Follow up in ${du}d`}
            </p>
          )}
        </article>

        <article className="glass-panel tool-panel">
          <p className="section-label">Log activity</p>
          <div className="crm-activity-form">
            <div className="crm-act-types">
              {(Object.keys(crmActivityMeta) as CrmActivityType[]).map((t) => (
                <button key={t} className={actType === t ? "tool-chip active" : "tool-chip"} onClick={() => setActType(t)}>
                  {crmActivityMeta[t].icon} {crmActivityMeta[t].label}
                </button>
              ))}
            </div>
            <label className="tool-field"><span>What happened?</span><span className="tool-input-wrap"><input value={actText} placeholder="Called about the Q4 referral…" onChange={(e) => setActText(e.target.value)} /></span></label>
            <div className="tool-form">
              <label className="tool-field"><span>Date</span><span className="tool-input-wrap"><input type="date" value={actDate} onChange={(e) => setActDate(e.target.value)} /></span></label>
              <label className="tool-field"><span>Set next follow-up (optional)</span><span className="tool-input-wrap"><input type="date" value={actNext} onChange={(e) => setActNext(e.target.value)} /></span></label>
            </div>
            <div className="tool-detail-actions">
              <button className="primary-button" onClick={() => addActivity(selected.id)}>Log activity</button>
            </div>
          </div>

          {selected.activities.length > 0 ? (
            <div className="crm-timeline">
              {selected.activities.map((a) => (
                <div className="crm-timeline-item" key={a.id}>
                  <span className="crm-timeline-icon" aria-hidden="true">{crmActivityMeta[a.type].icon}</span>
                  <div>
                    <div className="crm-timeline-meta"><strong>{crmActivityMeta[a.type].label}</strong><span>{a.date}</span></div>
                    <p>{a.text}</p>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="tool-hint">No activity logged yet. Every call, email, and meeting you log builds the relationship history.</p>
          )}
        </article>

        <div className="tool-detail-actions">
          <button className="secondary-button crm-danger" onClick={() => removeContact(selected.id)}>Delete contact</button>
        </div>
      </div>
    );
  }

  // ---- List view ----
  return (
    <div className="tool-body">
      <article className="glass-panel tool-panel">
        <div className="tool-metric-grid crm-stats">
          <div className="tool-metric"><strong>{stats.total}</strong><span>Contacts</span></div>
          <div className="tool-metric"><strong>{stats.dueThisWeek}</strong><span>Due this week</span></div>
          <div className={stats.overdue ? "tool-metric crm-metric-alert" : "tool-metric"}><strong>{stats.overdue}</strong><span>Overdue</span></div>
          <div className="tool-metric"><strong>{stats.active}</strong><span>Active</span></div>
          <div className="tool-metric"><strong>{stats.priority}</strong><span>Priority</span></div>
        </div>
      </article>

      <div className="tools-toolbar">
        <div className="tools-search">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <circle cx="11" cy="11" r="7" /><path d="m20 20-3.5-3.5" />
          </svg>
          <input value={search} placeholder="Search contacts…" onChange={(e) => setSearch(e.target.value)} aria-label="Search contacts" />
          {search && <button className="tools-search-clear" onClick={() => setSearch("")} aria-label="Clear">×</button>}
        </div>
        <button className="primary-button" onClick={() => setShowAdd((v) => !v)}>{showAdd ? "Close" : "+ Add contact"}</button>
        {contacts.length > 0 && <button className="secondary-button" onClick={exportCsv}>Export CSV</button>}
      </div>

      <div className="tools-toolbar">
        <div className="tools-filters">
          <button className={stageFilter === "all" ? "tool-chip active" : "tool-chip"} onClick={() => setStageFilter("all")}>All stages</button>
          {crmStages.map((s) => (
            <button key={s.key} className={stageFilter === s.key ? "tool-chip active" : "tool-chip"} onClick={() => setStageFilter(s.key)}>{s.label}</button>
          ))}
        </div>
        <label className="crm-sort">
          <span>Sort</span>
          <select value={sort} onChange={(e) => setSort(e.target.value as typeof sort)}>
            <option value="followup">Follow-up date</option>
            <option value="recent">Recently added</option>
            <option value="name">Name</option>
          </select>
        </label>
      </div>

      {showAdd && (
        <article className="glass-panel tool-panel">
          <p className="section-label">New contact</p>
          <div className="tool-form">
            <label className="tool-field"><span>Name</span><span className="tool-input-wrap"><input value={name} placeholder="Who did you meet?" onChange={(e) => setName(e.target.value)} /></span></label>
            <label className="tool-field"><span>Company</span><span className="tool-input-wrap"><input value={company} onChange={(e) => setCompany(e.target.value)} /></span></label>
            <label className="tool-field"><span>Met at</span><span className="tool-input-wrap"><input value={metAt} placeholder="Breakfast Club, Mingle…" onChange={(e) => setMetAt(e.target.value)} /></span></label>
            <label className="tool-field"><span>Follow up by</span><span className="tool-input-wrap"><input type="date" value={followUp} onChange={(e) => setFollowUp(e.target.value)} /></span></label>
          </div>
          <div className="crm-add-actions">
            <button className="primary-button" onClick={addContact}>Add contact</button>
            {uncontacted.length > 0 && (
              <label className="crm-import">
                <span>or import from community directory</span>
                <select value={importId} onChange={(e) => { setImportId(e.target.value); if (e.target.value) importFromDirectory(e.target.value); }}>
                  <option value="">Choose a member…</option>
                  {uncontacted.map((m) => (
                    <option key={m.id} value={m.id}>{m.name}{businessById.get(m.businessId) ? ` — ${businessById.get(m.businessId)!.name}` : ""}</option>
                  ))}
                </select>
              </label>
            )}
          </div>
        </article>
      )}

      {visible.length === 0 ? (
        <article className="glass-panel tool-panel">
          <p className="tool-hint">
            {contacts.length === 0
              ? "No contacts yet. Add the people you meet at Breakfast Club and Mingles, or import them from the community directory — everything saves on this device."
              : "No contacts match your search or filter."}
          </p>
        </article>
      ) : (
        visible.map((c) => {
          const isOverdue = c.stage !== "dormant" && c.followUp && c.followUp < today;
          const last = c.activities[0];
          return (
            <button className="glass-panel tool-panel crm-card" key={c.id} onClick={() => setSelectedId(c.id)}>
              <div className="crm-head">
                <div className="crm-head-main">
                  {c.priority && <span className="crm-star-mini" aria-label="Priority">★</span>}
                  <div>
                    <h4>{c.name || "Unnamed"}{c.company && <span className="crm-company"> · {c.company}</span>}</h4>
                    <span className="tool-hint">
                      {c.title ? `${c.title} · ` : ""}{last ? `Last: ${crmActivityMeta[last.type].label} ${last.date}` : c.metAt ? `Met at ${c.metAt}` : "No activity yet"}
                    </span>
                  </div>
                </div>
                <span className={`crm-stage-badge stage-${c.stage}`}>{crmStageLabel(c.stage)}</span>
              </div>
              {c.tags.length > 0 && (
                <div className="crm-tags">{c.tags.map((t) => <span className="crm-tag" key={t}>{t}</span>)}</div>
              )}
              <div className="crm-card-foot">
                {c.followUp ? (
                  <span className={isOverdue ? "crm-followup overdue" : "crm-followup"}>
                    {isOverdue ? `Overdue · ${c.followUp}` : `Follow up ${c.followUp}`}
                  </span>
                ) : <span className="tool-hint">No follow-up set</span>}
                <span className="crm-open">Open →</span>
              </div>
            </button>
          );
        })
      )}
    </div>
  );
}

// A reusable "this is sample content" banner for the stubbed tools.
function SampleBanner({ children }: { children: React.ReactNode }) {
  return (
    <div className="sample-banner no-print">
      <span className="sample-tag">Sample data</span>
      <span>{children}</span>
    </div>
  );
}

// ---- Tax & Compliance Calendar (SAMPLE DATA — verify before relying on it) ----
type TaxScope = "Federal" | "PA" | "Local";
const taxDeadlines: { date: string; title: string; detail: string; scope: TaxScope }[] = [
  { date: "2026-01-15", title: "Q4 2025 estimated tax", detail: "4th-quarter estimated income tax payment for 2025.", scope: "Federal" },
  { date: "2026-01-31", title: "W-2 & 1099-NEC to recipients", detail: "Furnish wage and contractor statements; file with SSA/IRS.", scope: "Federal" },
  { date: "2026-03-16", title: "S-corp & partnership returns", detail: "Form 1120-S / 1065 due (or file for extension).", scope: "Federal" },
  { date: "2026-04-15", title: "Individual & C-corp returns · Q1 estimate", detail: "Form 1040 / 1120 and 1st-quarter 2026 estimated tax.", scope: "Federal" },
  { date: "2026-04-15", title: "PA personal income tax", detail: "PA-40 return and any balance due.", scope: "PA" },
  { date: "2026-06-15", title: "Q2 estimated tax", detail: "2nd-quarter 2026 estimated income tax payment.", scope: "Federal" },
  { date: "2026-06-30", title: "PA annual report", detail: "Annual report for many PA business entities (staggered deadlines).", scope: "PA" },
  { date: "2026-09-15", title: "Q3 estimate · extended S-corp/partnership", detail: "3rd-quarter estimate and extended 1120-S / 1065.", scope: "Federal" },
  { date: "2026-10-15", title: "Extended individual & C-corp returns", detail: "Final deadline for returns on extension.", scope: "Federal" },
  { date: "2026-04-15", title: "Reading business privilege / mercantile tax", detail: "Local business tax filings vary by municipality — check with your township or the City of Reading.", scope: "Local" }
];

type CustomDeadline = { id: string; date: string; title: string; detail: string; scope: TaxScope };
type TaxStore = { done: string[]; custom: CustomDeadline[] };

function TaxCalendarTool() {
  const STORE_KEY = TOOL_KEYS.tax;
  const [scope, setScope] = useState<"all" | TaxScope>("all");
  const [hideDone, setHideDone] = useState(false);
  const [showAdd, setShowAdd] = useState(false);
  const [store, setStore] = useState<TaxStore>(() => loadTool<TaxStore>(STORE_KEY, { done: [], custom: [] }));
  const [nd, setNd] = useState({ date: "", title: "", detail: "", scope: "Federal" as TaxScope });
  const today = new Date().toISOString().slice(0, 10);

  function persist(next: TaxStore) {
    setStore(next);
    saveTool(STORE_KEY, next);
  }
  function toggleDone(id: string) {
    persist({ ...store, done: store.done.includes(id) ? store.done.filter((x) => x !== id) : [...store.done, id] });
  }
  function addDeadline() {
    if (!nd.date || !nd.title.trim()) return;
    persist({ ...store, custom: [...store.custom, { id: `cd-${Date.now()}`, date: nd.date, title: nd.title.trim(), detail: nd.detail.trim(), scope: nd.scope }] });
    setNd({ date: "", title: "", detail: "", scope: "Federal" });
    setShowAdd(false);
  }
  function removeCustom(id: string) {
    persist({ ...store, custom: store.custom.filter((c) => c.id !== id), done: store.done.filter((x) => x !== id) });
  }

  function daysUntil(date: string) {
    const ms = new Date(date + "T00:00:00").getTime() - new Date(today + "T00:00:00").getTime();
    return Math.round(ms / 86400000);
  }

  const all = [
    ...taxDeadlines.map((d, i) => ({ ...d, id: `s-${i}`, custom: false })),
    ...store.custom.map((c) => ({ ...c, custom: true }))
  ];
  const shown = all
    .filter((d) => scope === "all" || d.scope === scope)
    .filter((d) => !hideDone || !store.done.includes(d.id))
    .sort((a, b) => a.date.localeCompare(b.date));
  const nextUp = all.filter((d) => d.date >= today && !store.done.includes(d.id)).sort((a, b) => a.date.localeCompare(b.date))[0];

  return (
    <div className="tool-body">
      <SampleBanner>Illustrative 2026 dates for planning only — not tax advice. Confirm exact deadlines with your accountant or the IRS/PA DOR. Add your own dates below.</SampleBanner>

      {nextUp && (
        <article className="glass-panel tool-panel">
          <p className="section-label">Next deadline</p>
          <h4 style={{ margin: "2px 0 2px" }}>{nextUp.title}</h4>
          <p className="tool-hint">{nextUp.date} · {daysUntil(nextUp.date)} days away · {nextUp.scope}</p>
        </article>
      )}

      <div className="tools-toolbar">
        <div className="tools-filters">
          {(["all", "Federal", "PA", "Local"] as const).map((s) => (
            <button key={s} className={scope === s ? "tool-chip active" : "tool-chip"} onClick={() => setScope(s)}>{s === "all" ? "All" : s}</button>
          ))}
        </div>
        <button className={hideDone ? "tool-chip active" : "tool-chip"} onClick={() => setHideDone((v) => !v)}>Hide done</button>
        <button className="primary-button" onClick={() => setShowAdd((v) => !v)}>{showAdd ? "Close" : "+ Add deadline"}</button>
      </div>

      {showAdd && (
        <article className="glass-panel tool-panel">
          <p className="section-label">Add your own deadline</p>
          <div className="tool-form">
            <label className="tool-field"><span>Date</span><span className="tool-input-wrap"><input type="date" value={nd.date} onChange={(e) => setNd({ ...nd, date: e.target.value })} /></span></label>
            <label className="tool-field"><span>Title</span><span className="tool-input-wrap"><input value={nd.title} placeholder="e.g. Quarterly sales tax" onChange={(e) => setNd({ ...nd, title: e.target.value })} /></span></label>
            <label className="tool-field"><span>Scope</span><span className="tool-input-wrap"><select value={nd.scope} onChange={(e) => setNd({ ...nd, scope: e.target.value as TaxScope })} style={{ border: "none", background: "none", width: "100%", fontFamily: "var(--font-body)", fontWeight: 700 }}><option>Federal</option><option>PA</option><option>Local</option></select></span></label>
            <label className="tool-field"><span>Detail</span><span className="tool-input-wrap"><input value={nd.detail} placeholder="Optional note" onChange={(e) => setNd({ ...nd, detail: e.target.value })} /></span></label>
          </div>
          <div className="tool-detail-actions"><button className="primary-button" onClick={addDeadline}>Add deadline</button></div>
        </article>
      )}

      <article className="glass-panel tool-panel">
        <div className="cal-list">
          {shown.map((d) => {
            const du = daysUntil(d.date);
            const isDone = store.done.includes(d.id);
            const past = du < 0;
            return (
              <div className={isDone ? "cal-row done" : past ? "cal-row past" : "cal-row"} key={d.id}>
                <div className="cal-date">
                  <strong>{new Date(d.date + "T00:00:00").toLocaleDateString(undefined, { month: "short", day: "numeric" })}</strong>
                  <small>{new Date(d.date + "T00:00:00").getFullYear()}</small>
                </div>
                <div className="cal-body">
                  <div className="cal-title">{d.title} <span className={`cal-scope scope-${d.scope.toLowerCase()}`}>{d.scope}</span>{d.custom && <span className="cal-scope scope-local">Yours</span>}</div>
                  {d.detail && <p>{d.detail}</p>}
                </div>
                <div className="cal-actions">
                  <span className="cal-when">{isDone ? "Done" : past ? "Passed" : du === 0 ? "Today" : `${du}d`}</span>
                  <button className="link-button" onClick={() => toggleDone(d.id)}>{isDone ? "Undo" : "✓ Done"}</button>
                  {d.custom && <button className="link-button danger" onClick={() => removeCustom(d.id)}>✕</button>}
                </div>
              </div>
            );
          })}
        </div>
      </article>
    </div>
  );
}

// ---- Grant & Local Resource Finder (SAMPLE DATA — verify links & eligibility) ----
type ResourceType = "Grant" | "Loan" | "Program" | "Mentorship";
const resources: { name: string; org: string; type: ResourceType; detail: string; url: string }[] = [
  { name: "Berks LaunchBox", org: "Penn State Berks", type: "Program", detail: "Free coworking, mentorship, and startup support for Berks County entrepreneurs.", url: "https://launchbox.psu.edu/" },
  { name: "Kutztown University SBDC", org: "PA SBDC network", type: "Mentorship", detail: "No-cost, confidential consulting and training for small businesses.", url: "https://www.kutztownsbdc.org/" },
  { name: "SCORE Northeastern PA", org: "SCORE / SBA", type: "Mentorship", detail: "Free volunteer business mentoring and workshops.", url: "https://www.score.org/" },
  { name: "SBA 7(a) Loan", org: "U.S. Small Business Administration", type: "Loan", detail: "Flexible, government-backed loans for working capital, equipment, and expansion.", url: "https://www.sba.gov/funding-programs/loans/7a-loans" },
  { name: "SBA Microloan", org: "U.S. Small Business Administration", type: "Loan", detail: "Loans up to $50,000 for startups and small businesses via local intermediaries.", url: "https://www.sba.gov/funding-programs/loans/microloans" },
  { name: "Berks County Community Foundation", org: "Berks County Community Foundation", type: "Grant", detail: "Local grant programs supporting community and economic development.", url: "https://bccf.org/" },
  { name: "Greater Reading Chamber Alliance", org: "GRCA", type: "Program", detail: "Business resources, advocacy, and economic-development programs for Greater Reading.", url: "https://greaterreading.org/" },
  { name: "PA DCED Funding & Programs", org: "PA Dept. of Community & Economic Development", type: "Grant", detail: "State grants, loans, and tax credits for Pennsylvania businesses.", url: "https://dced.pa.gov/programs-funding/" }
];

type GrantTrack = { status: string; note: string };
const grantStatuses = ["none", "interested", "applied", "awarded", "declined"];
const grantStatusLabel: Record<string, string> = { none: "Not tracked", interested: "Interested", applied: "Applied", awarded: "Awarded", declined: "Declined" };

function GrantFinderTool() {
  const STORE_KEY = TOOL_KEYS.grants;
  const [type, setType] = useState<"all" | ResourceType>("all");
  const [query, setQuery] = useState("");
  const [trackedOnly, setTrackedOnly] = useState(false);
  const [tracking, setTracking] = useState<Record<string, GrantTrack>>(() => loadTool<Record<string, GrantTrack>>(STORE_KEY, {}));

  function setTrack(name: string, patch: Partial<GrantTrack>) {
    const base: GrantTrack = tracking[name] ?? { status: "none", note: "" };
    const next = { ...tracking, [name]: { ...base, ...patch } };
    setTracking(next);
    saveTool(STORE_KEY, next);
  }

  const q = query.trim().toLowerCase();
  const shown = resources.filter((r) => {
    if (type !== "all" && r.type !== type) return false;
    if (trackedOnly && (!tracking[r.name] || tracking[r.name].status === "none")) return false;
    if (!q) return true;
    return `${r.name} ${r.org} ${r.detail}`.toLowerCase().includes(q);
  });
  const trackedCount = Object.values(tracking).filter((t) => t.status && t.status !== "none").length;

  return (
    <div className="tool-body">
      <SampleBanner>A starter list of real Berks/PA/federal programs — verify current links, eligibility, and deadlines before applying. Track your applications below.</SampleBanner>

      <article className="glass-panel tool-panel">
        <label className="tool-field">
          <span>Search resources</span>
          <span className="tool-input-wrap"><input value={query} placeholder="loan, mentorship, grant…" onChange={(e) => setQuery(e.target.value)} /></span>
        </label>
        <div className="tools-toolbar">
          <div className="tools-filters">
            {(["all", "Grant", "Loan", "Program", "Mentorship"] as const).map((t) => (
              <button key={t} className={type === t ? "tool-chip active" : "tool-chip"} onClick={() => setType(t)}>{t === "all" ? "All" : t}</button>
            ))}
          </div>
          <button className={trackedOnly ? "tool-chip active" : "tool-chip"} onClick={() => setTrackedOnly((v) => !v)}>Tracked ({trackedCount})</button>
        </div>
      </article>

      {shown.map((r) => {
        const track = tracking[r.name] ?? { status: "none", note: "" };
        return (
          <article className="glass-panel tool-panel resource-card" key={r.name}>
            <div className="resource-head">
              <div>
                <h4>{r.name}</h4>
                <span className="tool-hint">{r.org}</span>
              </div>
              <span className={`cal-scope res-${r.type.toLowerCase()}`}>{r.type}</span>
            </div>
            <p className="crm-note">{r.detail}</p>
            <div className="grant-track">
              <label className="grant-status">
                <span>Status</span>
                <select value={track.status} onChange={(e) => setTrack(r.name, { status: e.target.value })}>
                  {grantStatuses.map((s) => <option key={s} value={s}>{grantStatusLabel[s]}</option>)}
                </select>
              </label>
              {track.status !== "none" && (
                <span className="tool-input-wrap grant-note"><input value={track.note} placeholder="Notes / deadline / contact" onChange={(e) => setTrack(r.name, { note: e.target.value })} /></span>
              )}
              <a className="secondary-button resource-link" href={r.url} target="_blank" rel="noreferrer">Visit ↗</a>
            </div>
          </article>
        );
      })}
      {shown.length === 0 && (
        <article className="glass-panel tool-panel"><p className="tool-hint">No resources match your search or filter.</p></article>
      )}
    </div>
  );
}

// ---- Document Template Library (SAMPLE templates — not legal advice) ----
const docTemplates: { id: string; name: string; category: string; body: string }[] = [
  {
    id: "nda",
    name: "Mutual NDA",
    category: "Agreements",
    body:
      "MUTUAL NON-DISCLOSURE AGREEMENT\n\nThis Agreement is made on [DATE] between [YOUR BUSINESS] and [OTHER PARTY].\n\n1. Purpose. The parties wish to explore [PURPOSE] and may share confidential information.\n2. Confidential Information. Any non-public business, technical, or financial information shared by either party.\n3. Obligations. Each party will keep the other's confidential information secret and use it only for the Purpose.\n4. Term. These obligations last for [NUMBER] years from the date above.\n\nSigned:\n[YOUR BUSINESS] ______________   [OTHER PARTY] ______________"
  },
  {
    id: "service-agreement",
    name: "Simple Service Agreement",
    category: "Agreements",
    body:
      "SERVICE AGREEMENT\n\nBetween [YOUR BUSINESS] (\"Provider\") and [CLIENT] (\"Client\"), dated [DATE].\n\n1. Services. Provider will deliver: [DESCRIBE SERVICES].\n2. Fees. Client will pay [AMOUNT], due [TERMS, e.g. 50% up front, balance on completion].\n3. Timeline. Work begins [START DATE] and is expected to finish by [END DATE].\n4. Cancellation. Either party may cancel with [NUMBER] days' written notice.\n\nSigned:\nProvider ______________   Client ______________"
  },
  {
    id: "proposal",
    name: "Project Proposal",
    category: "Sales",
    body:
      "PROJECT PROPOSAL\n\nPrepared for [CLIENT] by [YOUR BUSINESS] on [DATE].\n\nOverview\n[One paragraph on the client's goal and how you'll help.]\n\nScope of Work\n- [Deliverable 1]\n- [Deliverable 2]\n- [Deliverable 3]\n\nInvestment\n[AMOUNT] — [payment terms].\n\nTimeline\n[Start] to [finish], with milestones at [dates].\n\nNext Steps\nReply to approve and we'll send an agreement to get started."
  },
  {
    id: "onboarding",
    name: "Client Onboarding Letter",
    category: "Client",
    body:
      "Dear [CLIENT],\n\nWelcome to [YOUR BUSINESS] — we're glad to be working with you!\n\nHere's what happens next:\n1. [First step]\n2. [Second step]\n3. [Third step]\n\nYour main point of contact is [NAME] at [EMAIL / PHONE]. Please send over [ANY ITEMS YOU NEED] at your convenience.\n\nThanks again for choosing us.\n\nWarmly,\n[YOUR NAME], [YOUR BUSINESS]"
  },
  {
    id: "referral-thankyou",
    name: "Referral Thank-You",
    category: "Client",
    body:
      "Hi [NAME],\n\nThank you so much for referring [WHO] to [YOUR BUSINESS]. Referrals from people I respect mean everything, and I'll take great care of them.\n\nIf there's ever anyone I can introduce you to in our community network, just say the word — I'm always happy to return the favor.\n\nGratefully,\n[YOUR NAME]"
  }
];

type SavedDoc = { id: string; name: string; body: string; date: string };

function DocTemplatesTool({ currentBusiness }: { currentBusiness?: Business }) {
  const STORE_KEY = TOOL_KEYS.docs;
  const bizName = currentBusiness?.name ?? "[YOUR BUSINESS]";
  const [saved, setSaved] = useState<SavedDoc[]>(() => loadTool<SavedDoc[]>(STORE_KEY, []));
  const [editor, setEditor] = useState<{ id: string | null; name: string; body: string } | null>(null);
  const [copied, setCopied] = useState(false);

  function persist(next: SavedDoc[]) {
    setSaved(next);
    saveTool(STORE_KEY, next);
  }
  function openTemplate(t: (typeof docTemplates)[number]) {
    setEditor({ id: null, name: t.name, body: t.body.replaceAll("[YOUR BUSINESS]", bizName) });
    setCopied(false);
  }
  function openSaved(d: SavedDoc) {
    setEditor({ id: d.id, name: d.name, body: d.body });
    setCopied(false);
  }
  function saveDoc() {
    if (!editor) return;
    if (editor.id) {
      persist(saved.map((d) => (d.id === editor.id ? { ...d, name: editor.name, body: editor.body } : d)));
    } else {
      const doc: SavedDoc = { id: `doc-${Date.now()}`, name: editor.name, body: editor.body, date: new Date().toISOString().slice(0, 10) };
      persist([doc, ...saved]);
      setEditor({ ...editor, id: doc.id });
    }
  }
  async function copy() {
    if (!editor) return;
    try {
      await navigator.clipboard.writeText(editor.body);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      // clipboard blocked — the member can still select the text manually
    }
  }

  if (editor) {
    return (
      <div className="tool-body">
        <button className="tool-back no-print" onClick={() => setEditor(null)}>← All templates</button>
        <SampleBanner>A simple starting template, not legal advice. Have important agreements reviewed by an attorney.</SampleBanner>
        <article className="glass-panel tool-panel no-print">
          <label className="tool-field"><span>Document name</span><span className="tool-input-wrap"><input value={editor.name} onChange={(e) => setEditor({ ...editor, name: e.target.value })} /></span></label>
          <label className="tool-field"><span>Edit your document — fill in the [BRACKETS]</span></label>
          <textarea className="doc-editor" value={editor.body} onChange={(e) => setEditor({ ...editor, body: e.target.value })} rows={16} />
        </article>
        <article className="glass-panel tool-panel tool-print" id="doc-print">
          <h3 style={{ margin: "0 0 4px" }}>{editor.name}</h3>
          <p className="draft-text">{editor.body}</p>
        </article>
        <div className="tool-detail-actions no-print">
          <button className="primary-button" onClick={saveDoc}>{editor.id ? "Save changes" : "Save document"}</button>
          <button className="secondary-button" onClick={copy}>{copied ? "Copied ✓" : "Copy"}</button>
          <button className="secondary-button" onClick={() => window.print()}>Print / Save PDF</button>
        </div>
      </div>
    );
  }

  const categories = Array.from(new Set(docTemplates.map((t) => t.category)));
  return (
    <div className="tool-body">
      <SampleBanner>Starter templates with fill-in-the-blanks — not legal advice. Review important documents with an attorney.</SampleBanner>

      {saved.length > 0 && (
        <section className="tool-category">
          <div className="tool-category-head"><h4>Your saved documents <span className="tool-cat-count">{saved.length}</span></h4></div>
          {saved.map((d) => (
            <article className="glass-panel tool-panel crm-card" key={d.id} onClick={() => openSaved(d)} role="button" tabIndex={0}>
              <div className="crm-head">
                <div className="crm-head-main"><div><h4>{d.name}</h4><span className="tool-hint">Saved {d.date}</span></div></div>
                <span className="crm-open">Open →</span>
              </div>
              <div className="tool-detail-actions">
                <button className="secondary-button crm-danger" onClick={(e) => { e.stopPropagation(); persist(saved.filter((x) => x.id !== d.id)); }}>Delete</button>
              </div>
            </article>
          ))}
        </section>
      )}

      {categories.map((cat) => (
        <section className="tool-category" key={cat}>
          <div className="tool-category-head"><h4>{cat}</h4></div>
          <div className="tools-grid">
            {docTemplates.filter((t) => t.category === cat).map((t) => (
              <button className="glass-panel tool-card" key={t.id} onClick={() => openTemplate(t)}>
                <span className="tool-card-icon" aria-hidden="true">📄</span>
                <h5>{t.name}</h5>
                <p>{t.category}</p>
                <span className="tool-card-open">Use template →</span>
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

function LearnView() {
  const [completed, setCompleted] = useState<Array<string | number>>([]);
  const [library, setLibrary] = useState<"podcasts" | "articles" | "videos">("podcasts");
  const [query, setQuery] = useState("");
  const [articleTopic, setArticleTopic] = useState("All topics");
  const [showAllPodcasts, setShowAllPodcasts] = useState(false);
  const progress = Math.round((completed.length / learningModules.length) * 100);
  const normalizedQuery = query.trim().toLowerCase();
  const matchingPodcasts = sbraPodcastEpisodes.filter((episode) => episode.title.toLowerCase().includes(normalizedQuery));
  const articleTopics = ["All topics", ...new Set(sbraArticles.map((article) => article.topic))];
  const matchingArticles = sbraArticles.filter((article) =>
    (articleTopic === "All topics" || article.topic === articleTopic) &&
    article.title.toLowerCase().includes(normalizedQuery)
  );
  const visiblePodcasts = showAllPodcasts || normalizedQuery ? matchingPodcasts : matchingPodcasts.slice(0, 12);
  return (
    <section className="learn-page">
      <div className="learning-grid">
        <article className="glass-panel learn-feature">
          <p className="section-label">Continue learning</p>
          <h3>Master the Referral Exchange</h3>
          <p>A short path from giving your first referral to closing the loop, built from the SBRA program.</p>
          <div className="learning-progress"><span style={{ width: `${progress}%` }} /></div>
          <p className="progress-copy">{completed.length} of {learningModules.length} complete</p>
          <button className="primary-button" onClick={() => setCompleted((items) => items.length === learningModules.length ? [] : [...items, learningModules.find((module) => !items.includes(module.number))!.number])}>{completed.length === learningModules.length ? "Restart learning path" : "Complete next module"}</button>
        </article>
        <div className="module-list">
          {learningModules.map((module) => (
            <article className={completed.includes(module.number) ? "glass-panel module complete" : "glass-panel module"} key={module.number}>
              <span>{completed.includes(module.number) ? "✓" : module.number}</span>
              <div>
                <h3>{module.title}</h3>
                <p>{module.description}</p>
              </div>
            </article>
          ))}
        </div>
      </div>
      <section className="learning-library" aria-labelledby="learning-library-title">
        <div className="learning-library-hero glass-panel">
          <div>
            <p className="section-label">Official SBRA library</p>
            <h3 id="learning-library-title">Advice from the people who built it</h3>
            <p>Explore every episode of the Small Business Resource Show and every article published in the SBRA news archive.</p>
          </div>
          <div className="learning-library-stats" aria-label="Library totals">
            <span><strong>{sbraPodcastEpisodes.length}</strong> podcast episodes</span>
            <span><strong>{sbraArticles.length}</strong> articles</span>
            <span><strong>{sbraVideoResources.length}</strong> video hubs</span>
          </div>
        </div>
        <div className="learning-library-controls">
          <div className="crm-view-tabs" role="tablist" aria-label="Learning library">
            <button role="tab" aria-selected={library === "podcasts"} className={library === "podcasts" ? "active" : ""} onClick={() => setLibrary("podcasts")}>Podcasts</button>
            <button role="tab" aria-selected={library === "articles"} className={library === "articles" ? "active" : ""} onClick={() => setLibrary("articles")}>Articles</button>
            <button role="tab" aria-selected={library === "videos"} className={library === "videos" ? "active" : ""} onClick={() => setLibrary("videos")}>Videos</button>
          </div>
          <label className="learning-search">
            <span className="sr-only">Search the SBRA learning library</span>
            <input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`Search ${library}…`} />
          </label>
        </div>
        {library === "podcasts" ? (
          <>
            <div className="podcast-grid podcast-library-grid">
              {visiblePodcasts.map((episode, index) => (
                <a className="glass-panel podcast-card" href={episode.url} target="_blank" rel="noreferrer" key={episode.url}>
                  <span className={`podcast-art podcast-${["blue", "coral", "violet"][index % 3]}`} aria-hidden="true">▶</span>
                  <div>
                    <small>SMALL BUSINESS RESOURCE SHOW</small>
                    <h4>{episode.title}</h4>
                    <p>{new Date(`${episode.date}T12:00:00`).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })} · {episode.duration}</p>
                    <strong>Listen on SBRA’s official podcast archive <span>↗</span></strong>
                  </div>
                </a>
              ))}
            </div>
            {!visiblePodcasts.length && <LibraryEmpty />}
            {!normalizedQuery && matchingPodcasts.length > 12 && (
              <button className="secondary-button learning-show-all" onClick={() => setShowAllPodcasts((current) => !current)}>
                {showAllPodcasts ? "Show latest episodes" : `Show all ${matchingPodcasts.length} episodes`}
              </button>
            )}
          </>
        ) : library === "articles" ? (
          <>
            <div className="learning-topic-row" aria-label="Article topics">
              {articleTopics.map((topic) => <button key={topic} className={articleTopic === topic ? "tool-chip active" : "tool-chip"} onClick={() => setArticleTopic(topic)}>{topic}</button>)}
            </div>
            {(articleTopic === "All topics" || articleTopic === "COVID-19 archive") && <p className="historical-content-note"><strong>Historical archive:</strong> COVID-19, PPP, grant, unemployment, reopening, and public-health posts describe 2020 programs and should not be treated as current guidance.</p>}
            <div className="article-library-grid">
              {matchingArticles.map((article) => (
                <a className="glass-panel article-library-card" href={article.url} target="_blank" rel="noreferrer" key={article.url}>
                  <span className="article-library-icon" aria-hidden="true">↗</span>
                  <small>{article.topic}</small>
                  <h4>{article.title}</h4>
                  <strong>Read on the SBRA website</strong>
                </a>
              ))}
            </div>
            {!matchingArticles.length && <LibraryEmpty />}
          </>
        ) : (
          <div className="article-library-grid">
            {sbraVideoResources.filter((resource) => `${resource.title} ${resource.description}`.toLowerCase().includes(normalizedQuery)).map((resource) => (
              <a className="glass-panel article-library-card" href={resource.url} target="_blank" rel="noreferrer" key={resource.url}>
                <span className="article-library-icon" aria-hidden="true">▶</span>
                <small>{resource.label}</small>
                <h4>{resource.title}</h4>
                <p>{resource.description}</p>
                <strong>Watch official SBRA videos ↗</strong>
              </a>
            ))}
          </div>
        )}
      </section>
    </section>
  );
}

function LibraryEmpty() {
  return <div className="glass-panel learning-library-empty"><strong>No resources found.</strong><span>Try a different keyword or topic.</span></div>;
}

function SupportView({
  focusRequest,
  onRequestFocused,
  requests,
  selectedCategory,
  detail,
  onCategory,
  onDetail,
  onCreateRequest
}: {
  focusRequest: boolean;
  onRequestFocused: () => void;
  requests: SupportRequest[];
  selectedCategory: string;
  detail: string;
  onCategory: (value: string) => void;
  onDetail: (value: string) => void;
  onCreateRequest: () => void;
}) {
  const requestRef = useRef<HTMLTextAreaElement>(null);
  useEffect(() => {
    if (!focusRequest) return;
    const frame = requestAnimationFrame(() => {
      requestRef.current?.focus({ preventScroll: true });
      requestRef.current?.closest("section")?.scrollIntoView({ block: "start" });
      onRequestFocused();
    });
    return () => cancelAnimationFrame(frame);
  }, [focusRequest, onRequestFocused]);
  const [resourceQuery, setResourceQuery] = useState("");
  const [resourceGroup, setResourceGroup] = useState("All resources");
  const supportGroups = ["All resources", ...new Set(sbraSupportResources.map((resource) => resource.group))];
  const normalizedQuery = resourceQuery.trim().toLowerCase();
  const visibleResources = sbraSupportResources.filter((resource) =>
    (resourceGroup === "All resources" || resource.group === resourceGroup) &&
    `${resource.title} ${resource.description}`.toLowerCase().includes(normalizedQuery)
  );
  return (
    <section className="support-page">
      <section className="glass-panel support-contact-hero">
        <div>
          <p className="section-label">SBRA Help Center</p>
          <h3>A little guidance. A real connection.</h3>
          <p>Connect with the SBRA team for help with your membership, benefits, or next business opportunity.</p>
        </div>
        <div className="support-contact-actions">
          <a className="primary-button" href="tel:+18148087272">Call 814-808-7272</a>
          <a className="secondary-button" href="mailto:gseibert@sbrassociation.com">Email SBRA</a>
          <a className="secondary-button" href="https://www.sbrassociation.com/contact" target="_blank" rel="noreferrer">Visit contact page ↗</a>
        </div>
      </section>
      <div className="support-layout">
        <section className="glass-panel support-card">
        <p className="section-label">Request support</p>
        <h3>{selectedCategory === "Event proposal" ? "Propose an event" : "Contact the SBRA team"}</h3>
        <p className="support-intro">Choose a topic and briefly describe what you need. Staff will follow up through your member email.</p>
        <div className="support-buttons">
          {!supportCategories.includes(selectedCategory) && <button className="active">{selectedCategory}</button>}
          {supportCategories.map((item) => (
            <button className={item === selectedCategory ? "active" : ""} key={item} onClick={() => onCategory(item)}>
              {item}
            </button>
          ))}
        </div>
        <textarea
          ref={requestRef}
          className="support-detail"
          aria-label="Support request detail"
          placeholder="Tell us what happened, what you expected, and any deadline we should know about..."
          value={detail}
          onChange={(event) => onDetail(event.target.value)}
        />
        <button className="primary-button request-submit" onClick={onCreateRequest}>
          Send to SBRA staff
        </button>
        </section>
        <section className="glass-panel support-card">
        <p className="section-label">Open requests</p>
        {requests.map((request) => (
          <div className="request-row" key={request.id}>
            <div>
              <strong>{request.title}</strong>
              <small>{request.detail}</small>
            </div>
            <span>{request.status}</span>
          </div>
        ))}
        </section>
      </div>
      <section className="support-resource-library" aria-labelledby="support-resource-title">
        <div className="podcast-heading">
          <div><p className="section-label">Member support documentation</p><h3 id="support-resource-title">Find the right resource</h3></div>
          <span>{sbraSupportResources.length} official SBRA resources</span>
        </div>
        <div className="learning-library-controls">
          <label className="learning-search"><span className="sr-only">Search support resources</span><input value={resourceQuery} onChange={(event) => setResourceQuery(event.target.value)} placeholder="Search support…" /></label>
          <div className="learning-topic-row" aria-label="Support resource groups">
            {supportGroups.map((group) => <button key={group} className={resourceGroup === group ? "tool-chip active" : "tool-chip"} onClick={() => setResourceGroup(group)}>{group}</button>)}
          </div>
        </div>
        <div className="support-resource-grid">
          {visibleResources.map((resource) => (
            <a className="glass-panel support-resource-card" href={resource.url} target="_blank" rel="noreferrer" key={resource.url}>
              <small>{resource.group}</small>
              {resource.access && <span className="support-access-badge">{resource.access}</span>}
              <h4>{resource.title}</h4>
              <p>{resource.description}</p>
              <strong>Open official resource ↗</strong>
            </a>
          ))}
        </div>
        {!visibleResources.length && <LibraryEmpty />}
      </section>
    </section>
  );
}

function ProfileView({
  member,
  business,
  onEdit
}: {
  member?: Member;
  business?: Business;
  onEdit: (member: Member) => void;
}) {
  if (!member) {
    return (
      <section className="glass-panel profile-card standalone-profile">
        <p className="section-label">My profile</p>
        <h3>No profile yet</h3>
      </section>
    );
  }

  const profileFields = [member.name, member.title, member.email, member.phone, member.bio, business?.servicesOffered, business?.referralsWanted];
  const completeFields = profileFields.filter((field) => Boolean(field?.trim())).length;
  const completion = Math.round((completeFields / profileFields.length) * 100);

  return (
    <section className="glass-panel profile-card standalone-profile">
      <div className="profile-hero gradient-a" />
      <div className="avatar floating">{initials(member.name)}</div>
      <p className="section-label">My profile</p>
      <h3>{member.name}</h3>
      <p>
        {member.title}
        {business ? ` · ${business.name}` : ""}
      </p>
      <div className="tag-row">
        {member.isOwner && <span>Owner</span>}
        {business && <span>{business.category}</span>}
        {business && <span>{tierLabels[business.tier]}</span>}
      </div>
      <p>{member.bio}</p>
      <div className="profile-completion">
        <div><strong>Profile strength</strong><span>{completion}% complete</span></div>
        <div className="learning-progress"><span style={{ width: `${completion}%` }} /></div>
        {completion < 100 && <p>Add your phone, bio, services, and ideal referrals so members know when to contact you.</p>}
      </div>
      <div className="profile-contact">
        <span>{member.email}</span>
        <span>{member.phone}</span>
      </div>
      <button className="primary-button profile-edit" onClick={() => onEdit(member)}>
        Edit Profile
      </button>
    </section>
  );
}

function MemberModal({
  draft,
  business,
  onChange,
  onClose,
  onSave
}: {
  draft: Member;
  business?: Business;
  onChange: (member: Member) => void;
  onClose: () => void;
  onSave: () => void;
}) {
  const dialogRef = useDialogFocus(onClose);
  return (
    <div className="modal-backdrop open" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={dialogRef} tabIndex={-1} className="glass-panel profile-modal" role="dialog" aria-modal="true" aria-labelledby="modal-name">
        <button className="modal-close" onClick={onClose} aria-label="Close profile">
          Close
        </button>
        <div className="modal-head">
          <div className="avatar large">{initials(draft.name)}</div>
          <div>
            <p className="section-label">My profile</p>
            <h3 id="modal-name">{draft.name}</h3>
            <p>{business ? business.name : draft.title}</p>
          </div>
        </div>

        <form className="profile-form">
          {memberFields.map((field) => (
            <label key={field} className={field === "bio" ? "wide" : ""}>
              {field}
              {field === "bio" ? (
                <textarea value={draft[field]} onChange={(event) => onChange({ ...draft, [field]: event.target.value })} />
              ) : (
                <input value={draft[field]} onChange={(event) => onChange({ ...draft, [field]: event.target.value })} />
              )}
            </label>
          ))}
        </form>

        <div className="modal-actions">
          <button className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-button" onClick={onSave}>
            Save Profile
          </button>
        </div>
      </section>
    </div>
  );
}

function referralAge(createdAt: number) {
  const days = Math.max(0, Math.round((Date.now() - createdAt) / 86400000));
  if (days === 0) return "today";
  return `${days}d ago`;
}

function memberLine(member: Member | undefined, businessById: Map<string, Business>) {
  if (!member) return "Unknown member";
  const business = businessById.get(member.businessId);
  return business ? `${member.name} · ${business.name}` : member.name;
}

function ReferralsView({
  referrals,
  memberById,
  businessById,
  currentMemberId,
  onGive,
  onEdit,
  onMarkWon,
  onMarkNotWon
}: {
  referrals: Referral[];
  memberById: Map<string, Member>;
  businessById: Map<string, Business>;
  currentMemberId: string;
  onGive: () => void;
  onEdit: (referral: Referral) => void;
  onMarkWon: (referral: Referral) => void;
  onMarkNotWon: (referral: Referral) => void;
}) {
  const [referralTab, setReferralTab] = useState<"pending" | "received" | "sent">("pending");
  const given = referrals.filter((referral) => referral.giverId === currentMemberId);
  const received = referrals.filter((referral) => referral.receiverId === currentMemberId);
  const wonGiven = given.filter((referral) => referral.status === "won");
  const points = given.length * REFERRAL_SENT_POINTS + wonGiven.length * REFERRAL_WON_BONUS_POINTS;

  const now = Date.now();
  // Top connectors over a rolling monthly window, ranked by earned points.
  const windowStart = now - LEADERBOARD_WINDOW_DAYS * REFERRAL_DAY_MS;
  const giverStats = new Map<string, { giverId: string; sent: number; won: number; points: number }>();
  for (const referral of referrals) {
    if (referral.createdAt < windowStart) continue;
    const stats = giverStats.get(referral.giverId) ?? { giverId: referral.giverId, sent: 0, won: 0, points: 0 };
    stats.sent += 1;
    stats.points += REFERRAL_SENT_POINTS;
    if (referral.status === "won") { stats.won += 1; stats.points += REFERRAL_WON_BONUS_POINTS; }
    giverStats.set(referral.giverId, stats);
  }
  const rankedGivers = [...giverStats.values()].sort((a, b) => b.points - a.points || b.sent - a.sent);
  const topGivers = rankedGivers.slice(0, 5);
  const myRankIndex = rankedGivers.findIndex((stats) => stats.giverId === currentMemberId);

  return (
    <section className="referrals-layout">
      <div className="referral-heading">
        <p>Keep your connections moving.</p>
        <button className="primary-button" onClick={onGive}>+ Send a referral</button>
      </div>
      <div className="view-switch" role="group" aria-label="Referral view">
        <button aria-pressed={referralTab === "pending"} onClick={() => setReferralTab("pending")}>Needs attention ({received.filter((r) => r.status === "sent").length})</button>
        <button aria-pressed={referralTab === "received"} onClick={() => setReferralTab("received")}>Received ({received.length})</button>
        <button aria-pressed={referralTab === "sent"} onClick={() => setReferralTab("sent")}>Sent ({given.length})</button>
      </div>
      <section className="referral-inbox" aria-label={referralTab === "pending" ? "Needs your attention" : referralTab === "received" ? "Received referrals" : "Sent referrals"}>
        {(referralTab === "sent" ? given : referralTab === "pending" ? received.filter((r) => r.status === "sent") : received).map((referral) => (
          <ReferralCard key={referral.id} referral={referral} perspective={referralTab === "sent" ? "given" : "received"} isStale={isReferralStale(referral, now)} memberById={memberById} businessById={businessById} onMarkWon={onMarkWon} onMarkNotWon={onMarkNotWon} onEdit={onEdit} />
        ))}
        {(referralTab === "sent" ? given.length === 0 : referralTab === "pending" ? !received.some((r) => r.status === "sent") : received.length === 0) && <div className="glass-panel empty-state">{referralTab === "pending" ? "You’re all caught up. No referrals need an update." : referralTab === "sent" ? "You haven’t sent a referral yet." : "No referrals received yet."}</div>}
      </section>
      <details className="glass-panel quiet-details">
        <summary>How referrals work</summary>
        <p>Send a lead or introduce two members. The receiving member marks the result Won or Not Won. You earn 10 points when you send a referral, plus 40 if it is Won.</p>
        <p className="impact-note">Referral activity in this demo is illustrative.</p>
      </details>
      <details className="glass-panel quiet-details">
        <summary>Your points & community leaderboard · {points} points</summary>
      <div className="metric-grid">
        <article className="glass-panel metric">
          <span>Sent</span>
          <strong>{given.length}</strong>
          <p>Referrals you sent</p>
        </article>
        <article className="glass-panel metric">
          <span>Received</span>
          <strong>{received.length}</strong>
          <p>Referrals to you</p>
        </article>
        <article className="glass-panel metric">
          <span>Successful referrals</span>
          <strong>{wonGiven.length}</strong>
          <p>Your referrals marked Won</p>
        </article>
        <article className="glass-panel metric">
          <span>Referral Points</span>
          <strong>{points}</strong>
          <p>10 sent + 40 Won bonus</p>
        </article>
      </div>

      {topGivers.length > 0 && (
        <div className="glass-panel leaderboard">
          <div className="leaderboard-head">
            <p className="section-label">Top Connector · last {LEADERBOARD_WINDOW_DAYS} days</p>
            {myRankIndex >= 0 && <span className="leaderboard-you">You&apos;re #{myRankIndex + 1}</span>}
          </div>
          <ol className="leaderboard-list">
            {topGivers.map((stats, index) => {
              const member = memberById.get(stats.giverId);
              const isYou = stats.giverId === currentMemberId;
              return (
                <li key={stats.giverId} className={isYou ? "leaderboard-row you" : "leaderboard-row"}>
                  <span className="leaderboard-rank">{index + 1}</span>
                  <span className="leaderboard-name">
                    {member?.name ?? "SBRA member"}
                    {isYou && <span className="leaderboard-tag">You</span>}
                  </span>
                  <span className="leaderboard-stat">
                    {stats.sent} sent · {stats.won} won
                  </span>
                  <span className="leaderboard-credit">{stats.points} pts</span>
                </li>
              );
            })}
          </ol>
          {myRankIndex >= topGivers.length && (
            <p className="leaderboard-selfnote">
              You&apos;re #{myRankIndex + 1} with {rankedGivers[myRankIndex].points} points — send another to climb.
            </p>
          )}
        </div>
      )}

      </details>
    </section>
  );
}

function ReferralCard({
  referral,
  perspective,
  isStale,
  memberById,
  businessById,
  onMarkWon,
  onMarkNotWon,
  onEdit
}: {
  referral: Referral;
  perspective: "given" | "received";
  isStale: boolean;
  memberById: Map<string, Member>;
  businessById: Map<string, Business>;
  onMarkWon: (referral: Referral) => void;
  onMarkNotWon: (referral: Referral) => void;
  onEdit: (referral: Referral) => void;
}) {
  const giver = memberById.get(referral.giverId);
  const receiver = memberById.get(referral.receiverId);
  const introduced = referral.introducedMemberId ? memberById.get(referral.introducedMemberId) : undefined;
  const isClosed = referral.status === "won" || referral.status === "not_won";
  const counterpart = perspective === "given" ? receiver : giver;

  return (
    <article className={`glass-panel referral-card status-${referral.status}`}>
      <div className="referral-card-head">
        <span className={`ref-kind ${referral.kind}`}>{referral.kind === "lead" ? "Lead" : "Intro"}</span>
        <span className={`status-chip ref-status ${referral.status}`}>{referralStatusLabels[referral.status]}</span>
        <span className="referral-age">{referralAge(referral.createdAt)}</span>
      </div>

      <p className="referral-direction">
        {perspective === "given" ? "To " : "From "}
        <strong>{memberLine(counterpart, businessById)}</strong>
      </p>

      {referral.kind === "lead" ? (
        <p className="referral-prospect">
          <span className="section-label">Prospect</span>
          {referral.prospectName || "—"}
          {referral.prospectContact ? ` · ${referral.prospectContact}` : ""}
        </p>
      ) : (
        <p className="referral-prospect">
          <span className="section-label">Introduce</span>
          {memberLine(introduced, businessById)}
        </p>
      )}

      <p className="referral-need">{referral.need}</p>

      {isStale && !isClosed && (
        <p className="referral-stale-chip">
          {perspective === "received"
            ? "Your move — update this"
            : `Waiting on ${counterpart?.name?.split(" ")[0] ?? "them"}`}
        </p>
      )}

      {referral.status === "won" && (
        <div className="referral-closed">
          <strong>Won · sender earned 50 points</strong>
        </div>
      )}
      {referral.status === "not_won" && <div className="referral-closed lost">Not Won · sender earned 10 points</div>}

      {perspective === "given" && !isClosed && <button className="secondary-button" onClick={() => onEdit(referral)}>Edit referral details</button>}
      {perspective === "received" && !isClosed && (
        <div className="referral-actions">
          <button className="primary-button" onClick={() => onMarkWon(referral)}>
            Won
          </button>
          <button className="secondary-button" onClick={() => onMarkNotWon(referral)}>
            Not Won
          </button>
        </div>
      )}
    </article>
  );
}

function GiveReferralModal({
  draft,
  editing = false,
  members,
  currentMemberId,
  businessById,
  onChange,
  onClose,
  onSubmit
}: {
  draft: ReferralDraft;
  editing?: boolean;
  members: Member[];
  currentMemberId: string;
  businessById: Map<string, Business>;
  onChange: (draft: ReferralDraft) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const dialogRef = useDialogFocus(onClose);
  const others = eligibleReferralMembers(members, currentMemberId);
  const introOptions = others.filter((member) => member.id !== draft.receiverId);
  const canSubmit =
    Boolean(draft.receiverId) &&
    draft.need.trim().length > 0 &&
    (draft.kind === "lead" ? hasLeadContact(draft.prospectName, draft.prospectContact) : Boolean(draft.introducedMemberId));

  return (
    <div className="modal-backdrop open" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={dialogRef} tabIndex={-1} className="glass-panel profile-modal" role="dialog" aria-modal="true" aria-labelledby="give-referral">
        <button className="modal-close" onClick={onClose} aria-label="Close referral form">
          Close
        </button>
        <div className="modal-head">
          <div className="avatar large">+</div>
          <div>
            <p className="section-label">{editing ? "Update referral" : "New referral"}</p>
            <h3 id="give-referral">{editing ? "Edit referral details" : "Give a referral"}</h3>
            <p>Send a lead or make an introduction.</p>
          </div>
        </div>

        <div hidden={editing} className="role-toggle referral-kind-toggle" role="group" aria-label="Referral kind">
          <button
            type="button"
            className={draft.kind === "lead" ? "active" : ""}
            aria-pressed={draft.kind === "lead"}
            onClick={() => onChange({ ...draft, kind: "lead" })}
          >
            Lead (external prospect)
          </button>
          <button
            type="button"
            className={draft.kind === "intro" ? "active" : ""}
            aria-pressed={draft.kind === "intro"}
            onClick={() => onChange({ ...draft, kind: "intro" })}
          >
            Intro (member to member)
          </button>
        </div>

        <form className="profile-form referral-form" onSubmit={(event) => event.preventDefault()}>
          <label className="wide">
            Refer to (required)
            <select disabled={editing} value={draft.receiverId} onChange={(event) => onChange({ ...draft, receiverId: event.target.value })}>
              <option value="">Choose a member…</option>
              {others.map((member) => (
                <option key={member.id} value={member.id}>
                  {memberLine(member, businessById)}
                </option>
              ))}
            </select>
          </label>

          {draft.kind === "lead" ? (
            <>
              <label>
                Contact name (required)
                <input
                  value={draft.prospectName}
                  onChange={(event) => onChange({ ...draft, prospectName: event.target.value })}
                />
              </label>
              <label>
                Email or phone (required)
                <input
                  value={draft.prospectContact}
                  onChange={(event) => onChange({ ...draft, prospectContact: event.target.value })}
                />
              </label>
              <label className="wide">
                What they need (required)
                <textarea value={draft.need} onChange={(event) => onChange({ ...draft, need: event.target.value })} />
              </label>
            </>
          ) : (
            <>
              <label className="wide">
                Member to introduce (required)
                <select
                  disabled={editing} value={draft.introducedMemberId}
                  onChange={(event) => onChange({ ...draft, introducedMemberId: event.target.value })}
                >
                  <option value="">Choose a member…</option>
                  {introOptions.map((member) => (
                    <option key={member.id} value={member.id}>
                      {memberLine(member, businessById)}
                    </option>
                  ))}
                </select>
              </label>
              <label className="wide">
                Why connect them (required)
                <textarea value={draft.need} onChange={(event) => onChange({ ...draft, need: event.target.value })} />
              </label>
            </>
          )}
        </form>

        <div className="modal-actions">
          <button className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-button" disabled={!canSubmit} onClick={onSubmit}>
            {editing ? "Save referral details" : "Send Referral"}
          </button>
        </div>
      </section>
    </div>
  );
}

function formatEventTime(startsAt: number, endsAt?: number) {
  const start = new Date(startsAt);
  const datePart = start.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric"
  });
  const startTime = start.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });
  const endTime = endsAt
    ? new Date(endsAt).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : null;
  return `${datePart} · ${startTime}${endTime ? ` – ${endTime}` : ""}`;
}

function EventsView({
  events,
  rsvps,
  memberById,
  currentMemberId,
  onCreate,
  onRsvp,
  onToggleCheckIn,
  canCreate
}: {
  events: CommunityEvent[];
  rsvps: Rsvp[];
  memberById: Map<string, Member>;
  currentMemberId: string;
  onCreate: () => void;
  onRsvp: (eventId: string, status: RsvpStatus) => void;
  onToggleCheckIn: (eventId: string) => void;
  canCreate: boolean;
}) {
  const sorted = [...events].sort((a, b) => a.startsAt - b.startsAt);

  return (
    <section className="events-layout">
      <div className="glass-panel referral-header">
        <div>
          <p className="section-label">Events &amp; Mingles</p>
          <h3>Show up and connect</h3>
          <p className="referral-sub">Breakfast Referral Club, Mingles, ribbon-cuttings, and workshops.</p>
        </div>
        <button className="primary-button" onClick={onCreate}>
          <span className="button-icon">+</span>
          {canCreate ? "Create event" : "Propose an event"}
        </button>
      </div>

      <div className="events-grid">
        {sorted.map((event) => {
          const eventRsvps = rsvps.filter((rsvp) => rsvp.eventId === event.id);
          const myRsvp = eventRsvps.find((rsvp) => rsvp.memberId === currentMemberId);
          return (
            <EventCard
              key={event.id}
              event={event}
              eventRsvps={eventRsvps}
              myRsvp={myRsvp}
              host={event.hostMemberId ? memberById.get(event.hostMemberId) : undefined}
              onRsvp={onRsvp}
              onToggleCheckIn={onToggleCheckIn}
            />
          );
        })}
        {events.length === 0 && <div className="empty-state">No upcoming events yet.</div>}
      </div>
    </section>
  );
}

function EventCard({
  event,
  eventRsvps,
  myRsvp,
  host,
  onRsvp,
  onToggleCheckIn
}: {
  event: CommunityEvent;
  eventRsvps: Rsvp[];
  myRsvp?: Rsvp;
  host?: Member;
  onRsvp: (eventId: string, status: RsvpStatus) => void;
  onToggleCheckIn: (eventId: string) => void;
}) {
  const [rsvpOpen, setRsvpOpen] = useState(false);
  const goingCount = eventRsvps.filter((rsvp) => rsvp.status === "going").length;
  const maybeCount = eventRsvps.filter((rsvp) => rsvp.status === "maybe").length;
  const statuses: RsvpStatus[] = ["going", "maybe", "declined"];
  const statusText: Record<RsvpStatus, string> = { going: "Going", maybe: "Maybe", declined: "Can't go" };
  const canceled = "status" in event && event.status === "canceled";

  return (
    <article className={`glass-panel event-card type-${event.type}${canceled ? " canceled" : ""}`}>
      <div className="event-card-head">
        <span className={`event-type-badge ${event.type}`}>{eventTypeLabels[event.type]}</span>
        {canceled && <span className="event-canceled-badge">Canceled</span>}
        {event.recurrence !== "none" && <span className="event-recurrence">{event.recurrence}</span>}
        <span className="event-cost">{event.cost > 0 ? `$${event.cost}` : "Free"}</span>
      </div>

      <h3 className="event-title">{event.title}</h3>
      <p className="event-when">{formatEventTime(event.startsAt, event.endsAt)}</p>

      <p className="event-venue">
        <strong>{event.venueName}</strong>
        {event.venueAddress ? <span>{event.venueAddress}</span> : null}
      </p>

      <details className="event-details"><summary>Event details</summary>
        {host && <p className="event-host">Hosted by {host.name}</p>}
        <p className="event-desc">{event.description}</p>
      </details>

      <div className="event-meta">
        <span>
          <strong>{goingCount}</strong> going
        </span>
        <span>
          <strong>{maybeCount}</strong> maybe
        </span>
        {event.capacity ? <span>Cap {event.capacity}</span> : null}
      </div>

      {canceled ? (
        <p className="event-canceled-note" role="status">This event was canceled. RSVP changes are unavailable.</p>
      ) : (
        <div>
          <button className="secondary-button rsvp-toggle" aria-expanded={rsvpOpen} onClick={() => setRsvpOpen(!rsvpOpen)}>{myRsvp ? `${statusText[myRsvp.status]} · Change RSVP` : "RSVP"}</button>
          {rsvpOpen && <div className="event-rsvp">{statuses.map((status) => (
            <button
              key={status}
              className={myRsvp?.status === status ? "rsvp-button active" : "rsvp-button"}
              aria-pressed={myRsvp?.status === status}
              onClick={() => { onRsvp(event.id, status); setRsvpOpen(false); }}
            >
              {statusText[status]}
            </button>
          ))}</div>}
        </div>
      )}

      {!canceled && myRsvp?.status === "going" && Date.now() >= event.startsAt - 60 * 60 * 1000 && Date.now() <= (event.endsAt ?? event.startsAt + 3 * 60 * 60 * 1000) && (
        <button
          className={myRsvp.checkedIn ? "secondary-button checkin-button checked" : "secondary-button checkin-button"}
          aria-pressed={myRsvp.checkedIn}
          onClick={() => onToggleCheckIn(event.id)}
        >
          {myRsvp.checkedIn ? "✓ Checked in" : "Check in"}
        </button>
      )}
    </article>
  );
}

function CreateEventModal({
  draft,
  onChange,
  onClose,
  onSubmit
}: {
  draft: EventDraft;
  onChange: (draft: EventDraft) => void;
  onClose: () => void;
  onSubmit: () => void;
}) {
  const dialogRef = useDialogFocus(onClose);
  const capacityError = validateEventCapacity(draft.capacity ? Number(draft.capacity) : undefined);
  const canSubmit = draft.title.trim().length > 0 && Boolean(draft.startsAt) && draft.venueName.trim().length > 0 && !capacityError;
  const eventTypes = Object.keys(eventTypeLabels) as EventType[];

  return (
    <div className="modal-backdrop open" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={dialogRef} tabIndex={-1} className="glass-panel profile-modal" role="dialog" aria-modal="true" aria-labelledby="create-event">
        <button className="modal-close" onClick={onClose} aria-label="Close event form">
          Close
        </button>
        <div className="modal-head">
          <div className="avatar large">+</div>
          <div>
            <p className="section-label">New event</p>
            <h3 id="create-event">Create an event</h3>
            <p>Host a Mingle, workshop, or gathering.</p>
          </div>
        </div>

        <form className="profile-form" onSubmit={(event) => event.preventDefault()}>
          <label className="wide">
            Title
            <input value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} />
          </label>
          <label>
            Type
            <select
              value={draft.type}
              onChange={(event) => onChange({ ...draft, type: event.target.value as EventType })}
            >
              {eventTypes.map((type) => (
                <option key={type} value={type}>
                  {eventTypeLabels[type]}
                </option>
              ))}
            </select>
          </label>
          <label>
            Date &amp; time
            <input
              type="datetime-local"
              value={draft.startsAt}
              onChange={(event) => onChange({ ...draft, startsAt: event.target.value })}
            />
          </label>
          <label>
            Venue name
            <input value={draft.venueName} onChange={(event) => onChange({ ...draft, venueName: event.target.value })} />
          </label>
          <label>
            Venue address
            <input
              value={draft.venueAddress}
              onChange={(event) => onChange({ ...draft, venueAddress: event.target.value })}
            />
          </label>
          <label>
            Cost ($, 0 = free)
            <input
              type="number"
              min="0"
              value={draft.cost}
              onChange={(event) => onChange({ ...draft, cost: event.target.value })}
            />
          </label>
          <label>
            Capacity (leave blank for no limit)
            <input
              type="number"
              min="1"
              step="1"
              value={draft.capacity}
              onChange={(event) => onChange({ ...draft, capacity: event.target.value })}
            />
          </label>
          <label className="wide">
            Description
            <textarea
              value={draft.description}
              onChange={(event) => onChange({ ...draft, description: event.target.value })}
            />
          </label>
        </form>

        {capacityError && <p className="form-feedback" role="alert">{capacityError}</p>}
        <div className="modal-actions">
          <button className="secondary-button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary-button" disabled={!canSubmit} onClick={onSubmit}>
            Create Event
          </button>
        </div>
      </section>
    </div>
  );
}

// Calls useSession() and relays the session up to SBRAApp. Rendered only in
// backend mode, so useSession() is always inside a SessionProvider and never
// runs (nor fetches /api/auth/session) in seed mode.
function SessionBridge({ onSession }: { onSession: (session: Session | null) => void }) {
  const { data } = useSession();
  useEffect(() => {
    onSession(data ?? null);
  }, [data, onSession]);
  return null;
}

function OnboardingWizard({
  draft,
  businesses,
  onChange,
  onClose,
  onFinish
}: {
  draft: OnboardingDraft;
  businesses: Business[];
  onChange: (draft: OnboardingDraft) => void;
  onClose: () => void;
  onFinish: () => void;
}) {
  const [step, setStep] = useState(1);
  const dialogRef = useDialogFocus(onClose);
  const canContinue = draft.name.trim().length > 0 && isValidEmail(draft.email);
  const canFinish =
    canContinue &&
    ((draft.mode === "create" && draft.businessName.trim().length > 0) ||
      (draft.mode === "join" && Boolean(draft.joinBusinessId)));

  return (
    <div className="modal-backdrop open" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
      <section ref={dialogRef} tabIndex={-1} className="glass-panel profile-modal onboarding-modal" role="dialog" aria-modal="true" aria-labelledby="onboarding">
        <button className="modal-close" onClick={onClose} aria-label="Close">
          Close
        </button>
        <div className="modal-head">
          <div className="avatar large">SB</div>
          <div>
            <p className="section-label">Join SBRA · Step {step} of 2</p>
            <h3 id="onboarding">{step === 1 ? "About you" : "Your business"}</h3>
            <p>Be Better. Grow Faster.</p>
          </div>
        </div>

        {step === 1 ? (
          <form className="profile-form" onSubmit={(event) => event.preventDefault()}>
            <label>
              Full name
              <input value={draft.name} onChange={(event) => onChange({ ...draft, name: event.target.value })} />
            </label>
            <label>
              Email
              <input type="email" value={draft.email} onChange={(event) => onChange({ ...draft, email: event.target.value })} />
            </label>
            <label>
              Your title
              <input value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} />
            </label>
            <label>
              Phone
              <input value={draft.phone} onChange={(event) => onChange({ ...draft, phone: event.target.value })} />
            </label>
            <label className="wide">
              Short bio
              <textarea value={draft.bio} onChange={(event) => onChange({ ...draft, bio: event.target.value })} />
            </label>
          </form>
        ) : (
          <>
            <div className="role-toggle onboarding-toggle" role="group" aria-label="Business option">
              <button
                type="button"
                className={draft.mode === "create" ? "active" : ""}
                aria-pressed={draft.mode === "create"}
                onClick={() => onChange({ ...draft, mode: "create" })}
              >
                Create a new business
              </button>
              <button
                type="button"
                className={draft.mode === "join" ? "active" : ""}
                aria-pressed={draft.mode === "join"}
                onClick={() => onChange({ ...draft, mode: "join" })}
              >
                Join an existing business
              </button>
            </div>

            {draft.mode === "create" ? (
              <form className="profile-form" onSubmit={(event) => event.preventDefault()}>
                <label className="wide">
                  Business name
                  <input value={draft.businessName} onChange={(event) => onChange({ ...draft, businessName: event.target.value })} />
                </label>
                <label>
                  Category
                  <input value={draft.category} onChange={(event) => onChange({ ...draft, category: event.target.value })} />
                </label>
                <label>
                  City
                  <input value={draft.city} onChange={(event) => onChange({ ...draft, city: event.target.value })} />
                </label>
                <label className="wide">
                  Services offered (comma-separated)
                  <input value={draft.servicesOffered} onChange={(event) => onChange({ ...draft, servicesOffered: event.target.value })} />
                </label>
                <label className="wide">
                  Referrals wanted
                  <textarea value={draft.referralsWanted} onChange={(event) => onChange({ ...draft, referralsWanted: event.target.value })} />
                </label>
                <p className="onboarding-note">You'll be the owner. Your membership tier is set by SBRA staff.</p>
              </form>
            ) : (
              <form className="profile-form" onSubmit={(event) => event.preventDefault()}>
                <label className="wide">
                  Choose your business
                  <select value={draft.joinBusinessId} onChange={(event) => onChange({ ...draft, joinBusinessId: event.target.value })}>
                    <option value="">Select a member business…</option>
                    {businesses.map((business) => (
                      <option key={business.id} value={business.id}>
                        {business.name} · {business.city}
                      </option>
                    ))}
                  </select>
                </label>
                <p className="onboarding-note">You'll join as a team member. The owner can update your role.</p>
              </form>
            )}
          </>
        )}

        <div className="modal-actions">
          {step === 2 && (
            <button className="secondary-button" onClick={() => setStep(1)}>
              Back
            </button>
          )}
          {step === 1 ? (
            <button className="primary-button" disabled={!canContinue} onClick={() => setStep(2)}>
              Continue
            </button>
          ) : (
            <button className="primary-button" disabled={!canFinish} onClick={onFinish}>
              Join SBRA
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
