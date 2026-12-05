"use client";

import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactElement, type ReactNode } from "react";
import { hasLeadContact } from "@/lib/member-validation";
import { validateEventCapacity } from "@/lib/admin-console";
import { directoryCategory, repairDirectoryBusiness } from "@/lib/directory-quality";
import { searchDirectory } from "@/lib/directory-search";
import { LoginIntroduction } from "./login-introduction";
import { SbraMark } from "./launch/sbra-mark";
import { GARY_ACTION_EVENT, type GaryActionDetail } from "./gary/actions";
import { LiveFeed } from "./live/live-feed";
import { BusinessProfile, MemberDirectory, type ProfileTab } from "./directory/member-directory";
import { InstantSavings } from "./savings/instant-savings";
import { LibraryView } from "./library/library-view";
import toolFrame from "./tools/tool-frame.module.css";
import { ToolsHub, rememberTool, toolIcon } from "./tools/tools-hub";
import { SupportPage } from "./support/support-page";
import { ProfilePage } from "./profile/profile-page";
import { EventsPage } from "./events/events-page";
import { ReferralsPage, ReferralComposer } from "./referrals/referrals-page";
import { MemberAdBanner, type MemberAd } from "./live/member-ad";
import { launchCategories } from "./launch/launch-wheel";
import { NetworkExplorer } from "./network-explorer";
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
import { BreakEvenTool } from "@/components/tools/breakeven-tool";
import { DocTemplatesTool } from "@/components/tools/doc-templates-tool";
import { GrantFinderTool } from "@/components/tools/grant-finder-tool";
import { ReferralTool } from "@/components/tools/referral-tool";
import { TaxCalendarTool } from "@/components/tools/tax-calendar-tool";
import { GoalTool } from "@/components/tools/goal-tool";
import { InvoiceTool } from "@/components/tools/invoice-tool";
import { LoanTool } from "@/components/tools/loan-tool";
import { ScorecardTool } from "@/components/tools/scorecard-tool";
import { MarketingTool } from "@/components/tools/marketing-tool";
import { PricingTool } from "@/components/tools/pricing-tool";
import type { Session } from "next-auth";
import { signIn as authSignIn, signOut as authSignOut, useSession } from "next-auth/react";
import * as backendActions from "@/app/actions";
import { loadTool, saveTool, downloadToolData, importToolData, previewToolData, TOOL_KEYS, type ImportPreview } from "@/lib/tool-storage";
import { APP_KEYS, membersKey, businessesKey, loadCollection, loadCollectionWithSeed, saveCollection, loadValue, saveValue, clearValue, clearAppData } from "@/lib/app-storage";
import { parseRosterFile } from "@/lib/importers";
import { normalizeCrmStore } from "@/lib/crm";
import { nationwideSeed, nationwideCommunities, showcaseMember, showcaseAdmin, demoToolSamples, demoCrmStore } from "@/lib/nationwide-demo";
import { communityOrganizations, getCommunityOrganization } from "@/lib/organizations";
import { brandFor } from "@/lib/brand";
import { sbraArticles, sbraPodcastEpisodes, sbraSupportResources } from "@/lib/sbra-content";
import { referralPointsForStatus } from "@/lib/referral-points";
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
  tierLabels,
  type Business,
  type Comment,
  type CommunityPost,
  type EventType,
  type Member,
  type MembershipTier,
  type PostAttachment,
  type ReactionType,
  type Reaction,
  type Referral,
  type ReferralKind,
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

type NavItem = { key: ViewKey; label: string; short?: string; count: string; icon: ViewKey; adminOnly?: boolean };

// The sidebar's main sections are the home wheel's categories, with the wheel's icons.
const wheelIcons = new Map<ViewKey, ReactNode>(launchCategories.map((category) => [category.view, category.icon]));

const navItems: NavItem[] = [
  { key: "community", label: "SBRA Live", short: "Live", count: "12", icon: "community" },
  { key: "directory", label: "Directory", count: "Members", icon: "directory" },
  { key: "opportunities", label: "Instant Savings", short: "Savings", count: "Perks & member offers", icon: "community" },
  { key: "referrals", label: "Connections", count: "Referrals", icon: "referrals" },
  { key: "events", label: "Events", count: "Mingles", icon: "events" },
  { key: "learn", label: "Library", count: String(sbraPodcastEpisodes.length + sbraArticles.length), icon: "learn" },
  { key: "tools", label: "Tools", count: "Kit", icon: "tools" },
  { key: "support", label: "Support", count: String(sbraSupportResources.length), icon: "support" },
  { key: "profile", label: "Profile", count: "You", icon: "profile" },
  { key: "admin", label: "Manage community", count: "Admin", icon: "admin", adminOnly: true }
];

const primaryNavKeys: ViewKey[] = launchCategories.map((category) => category.view);

// Everything lives under one of the five wheel sections. Secondary pages are a
// switch at the top of their section instead of a "More" menu.
const sectionSwitches: Partial<Record<ViewKey, { view: ViewKey; label: string; es: string }[]>> = {
  community: [{ view: "community", label: "Feed", es: "Novedades" }, { view: "events", label: "Events", es: "Eventos" }],
  directory: [{ view: "directory", label: "Members", es: "Miembros" }, { view: "referrals", label: "Referrals", es: "Referencias" }],
  learn: [{ view: "learn", label: "Learn", es: "Aprender" }, { view: "support", label: "Programs & help", es: "Programas y ayuda" }]
};
const sectionOf = (view: ViewKey): ViewKey =>
  (Object.entries(sectionSwitches).find(([, items]) => items?.some((item) => item.view === view))?.[0] as ViewKey | undefined) ?? view;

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
          "Your points, referrals given and received, what's waiting on you, a monthly history and your next milestone.",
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
          "Your customers in one clean list: where each one stands, when you last talked, and what comes next.",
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
          "Agreements, proposals, reminders and thank-yous. Fill in the blanks in a simple form, then save, copy, download or print.",
        icon: "📄",
        status: "soon"
      },
      {
        id: "breakeven-onepager",
        name: "Break-even & Margin One-Pagers",
        tagline: "Printable cheat sheets for your numbers",
        description:
          "How many sales a month cover your costs, how far above or below you are, what-if moves, and a printable one-pager.",
        icon: "📊",
        status: "soon"
      },
      {
        id: "tax-calendar",
        name: "Tax & Compliance Calendar",
        tagline: "Never miss a deadline",
        description:
          "Federal, PA and local deadlines for your type of business, with a countdown, check-offs and calendar reminders.",
        icon: "🗓️",
        status: "soon"
      },
      {
        id: "grant-finder",
        name: "Grant & Local Resource Finder",
        tagline: "Money and help near you",
        description:
          "Grants, loans, free advice and local programs matched to what you need, with a tracker for what you apply to.",
        icon: "🧭",
        status: "soon"
      }
    ]
  }
];

// Every member tool, flattened across categories — surfaced as a full toolkit
// strip on the community home page so members can reach any tool in one click.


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
  // A tab inside a section, picked on the home wheel (#view=referrals&sub=sent).
  const [pendingSub, setPendingSub] = useState<{ view: ViewKey; sub: string } | null>(null);
  const subFor = (view: ViewKey) => (pendingSub?.view === view ? pendingSub.sub : undefined);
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
    persistLocal ? loadCollectionWithSeed(APP_KEYS.posts, communityPosts) : communityPosts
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
    persistLocal ? loadCollectionWithSeed(APP_KEYS.events, eventSeed) : eventSeed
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
  const [profileTab, setProfileTab] = useState<ProfileTab>("about");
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
    if (location.tool) setPendingToolId(location.tool);
    setPendingSub(location.sub ? { view: location.view, sub: location.sub } : null);
    setClientReady(true);
  }, []);

  useEffect(() => {
    const restoreLocation = () => {
      const location = readAppLocation(window.location.hash);
      selectOrganization(location.community);
      setActiveView(location.view === "admin" && role !== "admin" ? "community" : location.view);
      if (location.tool) setPendingToolId(location.tool);
      if (location.sub) setPendingSub({ view: location.view, sub: location.sub });
    setPendingSub(location.sub ? { view: location.view, sub: location.sub } : null);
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
  // Keep member navigation consistent; management lives in a separate area.
  const adminNavItem = visibleNav.find((item) => item.key === "admin");
  const sidebarNav = primaryNav;
  const mobilePrimaryNav = primaryNav;
  const activeSection = sectionOf(activeView);
  const activeSwitch = sectionSwitches[activeSection];

  const categories = useMemo(
    () => Array.from(new Set(businesses.map((business) => directoryCategory(business.category)))).sort(),
    [businesses]
  );

  // Ranked, typo-tolerant search; the category filter narrows the pool first.
  const directorySearch = useMemo(() => {
    const pool = categoryFilter === "all" ? businesses : businesses.filter((business) => directoryCategory(business.category) === categoryFilter);
    return searchDirectory(pool, search, (business) => membersByBusiness.get(business.id) ?? []);
  }, [businesses, categoryFilter, membersByBusiness, search]);
  const filteredBusinesses = directorySearch.results;

  const globalResults = useMemo<GlobalSearchResult[]>(() => {
    if (!globalSearch.trim()) return [];

    const results: GlobalSearchResult[] = [];
    searchDirectory(businesses, globalSearch, (business) => membersByBusiness.get(business.id) ?? []).results.slice(0, 8).forEach((business) => {
      results.push({
        id: `business-${business.id}`,
        label: business.name,
        detail: `${directoryCategory(business.category)} · ${business.category}`,
        view: "directory",
        businessId: business.id
      });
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
  }, [businessById, businesses, globalSearch, members, membersByBusiness, posts, requests]);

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

  function openBusiness(business: Business, tab: ProfileTab = "about") {
    setProfileTab(tab);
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

  /** One reaction per member per post: picking the same type again removes it, another type replaces it. */
  function toggleReaction(postId: string, type: ReactionType = "celebrate") {
    if (!currentMember) return;
    const memberId = currentMember.id;
    if (liveServices && liveProfile) {
      void toggleLiveReaction(postId, memberId, type);
      return;
    }
    if (dbEnabled) void backendActions.toggleReaction(postId, memberId);
    setReactions((records) => {
      const existing = records.find((reaction) => reaction.postId === postId && reaction.memberId === memberId);
      const others = records.filter((reaction) => reaction !== existing);
      if (existing?.type === type) return others;
      return [...others, { id: `rx-${Date.now()}`, postId, memberId, type }];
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
    setPendingSub(null);
    changeView(view);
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
    setPosts(persistLocal ? loadCollectionWithSeed(collectionKey(APP_KEYS.posts, organizationId), demo?.posts ?? communityPosts) : demo?.posts ?? communityPosts);
    setComments(persistLocal ? loadCollection(collectionKey(APP_KEYS.comments, organizationId), demo?.comments ?? commentSeed) : demo?.comments ?? commentSeed);
    setReactions(persistLocal ? loadCollection(collectionKey(APP_KEYS.reactions, organizationId), demo?.reactions ?? reactionSeed) : demo?.reactions ?? reactionSeed);
    setRequests(persistLocal ? loadCollection(collectionKey(APP_KEYS.requests, organizationId), demo?.requests ?? supportRequests) : demo?.requests ?? supportRequests);
    setReferrals(persistLocal ? loadCollection(collectionKey(APP_KEYS.referrals, organizationId), demo?.referrals ?? referralSeed) : demo?.referrals ?? referralSeed);
    setEvents(persistLocal ? loadCollectionWithSeed(collectionKey(APP_KEYS.events, organizationId), demo?.events ?? eventSeed) : demo?.events ?? eventSeed);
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


        <nav className="nav-list" aria-label="Primary">
          {sidebarNav.map((item) => (
            <NavButton key={item.key} item={item} active={activeSection === item.key} onClick={() => selectNav(item.key)} />
          ))}
        </nav>
        {adminNavItem && !brand.directoryOnly && <nav className="nav-list community-management" aria-label="Community management"><NavButton item={adminNavItem} active={activeView === "admin"} onClick={() => selectNav("admin")} /></nav>}

        <section className="theme-card">
          <p className="section-label">{brand.spanish ? "Sesión activa" : "Signed in"}</p>
          <div className="role-grid compact">
            <div
              className={brand.directoryOnly ? undefined : "signed-in-link"}
              role={brand.directoryOnly ? undefined : "button"}
              tabIndex={brand.directoryOnly ? undefined : 0}
              title={brand.directoryOnly ? undefined : "View my profile"}
              onClick={brand.directoryOnly ? undefined : () => selectNav("profile")}
              onKeyDown={brand.directoryOnly ? undefined : (event) => { if (event.key === "Enter") selectNav("profile"); }}
            >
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
            {!brand.directoryOnly && currentMember && (
              <button
                className={activeView === "profile" ? "avatar-button active" : "avatar-button"}
                aria-label={brand.spanish ? "Mi perfil" : "My profile"}
                title={brand.spanish ? "Mi perfil" : "My profile"}
                onClick={() => selectNav("profile")}
              >
                {currentMember.photo ? <img src={currentMember.photo} alt="" /> : initials(currentMember.name)}
              </button>
            )}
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
              <div className="settings-actions">
                <button onClick={() => { setSettingsOpen(false); selectNav("profile"); }}>My profile</button>
                {adminNavItem && <button onClick={() => { setSettingsOpen(false); selectNav("admin"); }}>Manage community</button>}
                <button onClick={() => void signOutCurrentUser()}>Sign out</button>
              </div>
            </div>
          )}
        </header>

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

        {!brand.directoryOnly && !nationalDemo && activeView !== "explore" && <MemberAdBanner ads={mockAds} spanish={brand.spanish} />}
        {!brand.directoryOnly && activeSwitch && (
          <div className="section-switch" role="tablist" aria-label={brand.spanish ? "Sección" : "Section"}>
            {activeSwitch.map((item) => (
              <button key={item.view} role="tab" aria-selected={activeView === item.view} className={activeView === item.view ? "active" : ""} onClick={() => selectNav(item.view)}>
                {brand.spanish ? item.es : item.label}
              </button>
            ))}
          </div>
        )}
        {activeView === "explore" && <NetworkExplorer demo memberIds={communityOrganizations.map(item => item.id)} onOpen={selectOrganization} />}
        {activeView === "opportunities" && !brand.directoryOnly && (
          <InstantSavings
            businesses={businesses}
            myBusinessId={currentMember?.businessId}
            onOpenOffer={(business) => openBusiness(business, "offer")}
            onAsk={() => { setPostCategory("Question"); setComposerOpen(true); selectNav("community"); }}
            spanish={brand.spanish}
            initialTab={subFor("opportunities")}
          />
        )}

        {!brand.directoryOnly && activeView === "community" && (
          <LiveFeed
            initialFilter={subFor("community")}
            posts={feedPosts}
            events={events}
            referrals={referrals}
            businesses={businesses}
            reactions={reactions}
            comments={comments}
            currentMemberId={currentMember?.id ?? ""}
            currentName={currentMember?.name ?? ""}
            currentBusiness={currentBusiness?.name}
            openComments={openComments}
            commentDrafts={commentDrafts}
            composerOpen={composerOpen}
            postDraft={postDraft}
            postCategory={postCategory}
            attachments={postAttachments}
            myRsvpFor={(eventId) => {
              const status = rsvps.find((r) => r.eventId === eventId && r.memberId === currentMember?.id)?.status;
              return status ? ({ going: "going", maybe: "a maybe", declined: "not going" } as Record<string, string>)[status] ?? status : null;
            }}
            onOpenComposer={(category) => {
              if (category) setPostCategory(category);
              setComposerOpen(true);
            }}
            onPostDraft={setPostDraft}
            onPostCategory={setPostCategory}
            onAddFiles={addPostFiles}
            onRemoveAttachment={removePostAttachment}
            onCreatePost={createPost}
            onCancelPost={() => {
              setComposerOpen(false);
              setPostDraft("");
              setPostAttachments([]);
            }}
            onReact={toggleReaction}
            onToggleCommentThread={toggleCommentThread}
            onCommentDraft={(postId, value) => setCommentDrafts((drafts) => ({ ...drafts, [postId]: value }))}
            onAddComment={addComment}
            onFindMember={() => selectNav("directory")}
            onGiveReferral={openReferralComposer}
            onViewEvents={() => selectNav("events")}
            onViewReferrals={() => selectNav("referrals")}
            onOpenTools={() => selectNav("tools")}
            onOpenBusiness={openBusiness}
          />
        )}
        {activeView === "directory" && (
          <MemberDirectory
            businesses={filteredBusinesses}
            membersByBusiness={membersByBusiness}
            categories={categories}
            categoryFilter={categoryFilter}
            search={search}
            searchInfo={directorySearch}
            onCategoryFilter={setCategoryFilter}
            onSearch={setSearch}
            onOpenBusiness={openBusiness}
            canRefer={(business) =>
              !brand.directoryOnly && business.id !== currentMember?.businessId &&
              eligibleReferralMembers(membersByBusiness.get(business.id) ?? [], currentMember?.id ?? "").length > 0
            }
            onRefer={openReferralForBusiness}
            spanish={brand.spanish}
            allowOffers={!brand.directoryOnly}
          />
        )}
        {!brand.directoryOnly && activeView === "referrals" && (
          <ReferralsPage
            initialTab={subFor("referrals")}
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
          <EventsPage
            initialScope={subFor("events")}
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
        {!brand.directoryOnly && activeView === "learn" && <LibraryView initialTab={subFor("learn")} />}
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
          <SupportPage
            requests={requests}
            categories={supportCategories}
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
          <ProfilePage
            member={currentMember}
            business={currentBusiness}
            tierLabel={currentBusiness ? tierLabels[currentBusiness.tier] : undefined}
            stats={{
              given: referrals.filter((r) => r.giverId === currentMember?.id).length,
              received: referrals.filter((r) => r.receiverId === currentMember?.id).length,
              won: referrals.filter((r) => r.status === "won" && (r.giverId === currentMember?.id || r.receiverId === currentMember?.id)).length,
              posts: posts.filter((post) => post.authorId === currentMember?.id).length
            }}
            upcoming={events
              .filter((event) => event.status !== "canceled" && event.startsAt >= Date.now() - 3600_000 && rsvps.some((r) => r.eventId === event.id && r.memberId === currentMember?.id && r.status === "going"))
              .sort((a, b) => a.startsAt - b.startsAt)
              .slice(0, 3)}
            onEdit={() => currentMember && openMemberEditor(currentMember)}
            onOpenBusiness={currentBusiness ? () => openBusiness(currentBusiness) : undefined}
            onGo={(view) => selectNav(view)}
            onSignOut={() => void signOutCurrentUser()}
          />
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
            initialTab={adminInitialTab ?? "today"}
          />
        )}
      </main>

      <nav className="glass-panel mobile-nav" aria-label="Mobile primary">
        {mobilePrimaryNav.map((item) => (
          <button
            key={item.key}
            ref={activeSection === item.key ? activeNavRef : null}
            className={activeSection === item.key ? "active" : ""}
            onClick={() => selectNav(item.key)}
            aria-label={item.label}
            aria-current={activeSection === item.key ? "page" : undefined}
          >
            <span className="mobile-icon">
              {wheelIcons.get(item.key) ?? <NavIcon icon={item.icon} />}
            </span>
            <span>{item.short ?? item.label}</span>
          </button>
        ))}
      </nav>

      {activeBusiness && (
        <BusinessProfile
          key={`${activeBusiness.id}-${profileTab}`}
          initialTab={profileTab}
          business={activeBusiness}
          members={membersByBusiness.get(activeBusiness.id) ?? []}
          posts={posts.filter((post) => !post.hidden && post.businessName === activeBusiness.name)}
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
          {wheelIcons.get(item.key) ?? <NavIcon icon={item.icon} />}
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
  const [openTool, setOpenTool] = useState<ToolDef | null>(null);
  const openToolById = (id: string) => {
    const tool = toolCategories.flatMap((category) => category.tools).find((t) => t.id === id);
    if (!tool) return;
    rememberTool(tool.id);
    setOpenTool(tool);
    window.scrollTo({ top: 0 });
  };

  // A home-page quick link can request a specific tool: open it, then clear the
  // request so navigating back to the hub doesn't force it open again.
  useEffect(() => {
    if (!initialToolId) return;
    const match = toolCategories.flatMap((category) => category.tools).find((tool) => tool.id === initialToolId);
    if (match) {
      rememberTool(match.id);
      setOpenTool(match);
    }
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

  if (openTool) {
    let body: ReactElement;
    if (openTool.id === "referral-roi") {
      body = <ReferralTool referrals={referrals} currentMemberId={currentMemberId} memberById={memberById} />;
    } else if (openTool.id === "pricing-margin") {
      body = <PricingTool />;
    } else if (openTool.id === "loan-cashflow") {
      body = <LoanTool />;
    } else if (openTool.id === "health-scorecard") {
      body = <ScorecardTool onOpenTool={openToolById} />;
    } else if (openTool.id === "goal-kpi") {
      body = <GoalTool />;
    } else if (openTool.id === "invoice-quote") {
      body = <InvoiceTool currentMember={currentMember} currentBusiness={currentBusiness} />;
    } else if (openTool.id === "breakeven-onepager") {
      body = <BreakEvenTool currentBusiness={currentBusiness} />;
    } else if (openTool.id === "marketing-content") {
      body = <MarketingTool currentBusiness={currentBusiness} currentMember={currentMember} onRequestAi={onGetHelp} />;
    } else if (openTool.id === "networking-crm") {
      body = <BusinessCrmTool key={currentBusiness?.id ?? currentMember?.businessId} businessId={currentBusiness?.id ?? currentMember?.businessId ?? "member-business"} members={members} businessById={businessById} referrals={referrals} currentMemberId={currentMemberId} />;
    } else if (openTool.id === "tax-calendar") {
      body = <TaxCalendarTool />;
    } else if (openTool.id === "grant-finder") {
      body = <GrantFinderTool />;
    } else if (openTool.id === "doc-templates") {
      body = <DocTemplatesTool currentBusiness={currentBusiness} currentMember={currentMember} />;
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
        className={`tools-page tool-detail-page ${toolFrame.frame}`}
        style={dstyle ? ({ ["--accent" as string]: dstyle.accent, ["--tint" as string]: dstyle.tint }) : undefined}
      >
        <header className={toolFrame.head}>
          <button type="button" className={toolFrame.back} aria-label="All tools" onClick={() => setOpenTool(null)}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m15 6-6 6 6 6" /></svg>
            <span>All tools</span>
          </button>
          <span className={toolFrame.icon} aria-hidden="true">{toolIcon(openTool.id)}</span>
          <div className={toolFrame.title}>
            <small>{openCategory?.title ?? "Member tool"}</small>
            <h3>{openTool.name}</h3>
            <p>{openTool.description}</p>
          </div>
        </header>
        {body}
      </section>
    );
  }

  return (
    <section className="tools-page">
      <ToolsHub
        categories={toolCategories}
        accents={categoryStyle}
        built={BUILT_TOOLS}
        onOpen={(id) => {
          const tool = toolCategories.flatMap((category) => category.tools).find((t) => t.id === id);
          if (tool) {
            rememberTool(tool.id);
            setOpenTool(tool);
          }
        }}
        onExport={handleExport}
        onImport={() => importInputRef.current?.click()}
        note={exportNote}
      />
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
  return (
    <ReferralComposer
      dialogRef={dialogRef}
      draft={draft}
      editing={editing}
      members={members}
      currentMemberId={currentMemberId}
      businessById={businessById}
      onChange={onChange}
      onClose={onClose}
      onSubmit={onSubmit}
    />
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
