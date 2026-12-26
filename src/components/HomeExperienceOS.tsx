"use client";

import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowRight,
  Award,
  Calendar,
  CheckCircle2,
  Clock,
  Compass,
  Gift,
  Heart,
  Layers,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  ShieldCheck,
  SlidersHorizontal,
  Star,
  UserPlus,
  Users,
  Vote,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { SupplierCompareDrawer } from "@/components/SupplierCompareDrawer";
import { BookingCheckoutModal } from "@/components/BookingCheckoutModal";
import { BookPlanButton } from "@/components/BookPlanButton";
import { ExternalBookingLink, siteNames } from "@/components/ExternalBookingLinks";
import { externalListingsFor } from "@/lib/partners/external-listings";
import {
  formatInr,
  type ComparedOffer,
  type DiscoveredExperience,
  type ExperienceSummary,
  type GroupPlanData,
  type ItineraryData,
} from "@/lib/client-types";

const MOOD_CARDS = [
  {
    id: "date-night",
    label: "Date night",
    tagline: "Candlelit rooftops, indie jazz & heritage coffee",
    image: "/images/experiences/rooftop-date.png",
    samplePrompt: "Perfect Saturday evening in Mumbai for a couple, budget ₹5,000",
  },
  {
    id: "fun-with-friends",
    label: "Fun with friends",
    tagline: "Underground comedy, warehouse gigs & padel",
    image: "/images/experiences/comedy-club.png",
    samplePrompt: "Plan a birthday celebration for 6 friends in Bandra under ₹8,000",
  },
  {
    id: "relax-unwind",
    label: "Relax and unwind",
    tagline: "Botanical spas, coastal stays & vinyl bars",
    image: "/images/experiences/spa-unwind.png",
    samplePrompt: "Slow Sunday afternoon spa and vinyl listening in Juhu under ₹4,500",
  },
  {
    id: "adventure",
    label: "Adventure",
    tagline: "Sunrise sea kayaking, electric karts & heists",
    image: "/images/experiences/kayak-alibaug.png",
    samplePrompt: "Find something exciting in Mumbai under ₹2,000 this Saturday",
  },
] as const;

/** Discovery cards shown before "Show all" (keeps the home page short on phones). */
const DISCOVERY_PREVIEW = 6;

const PROMPT_CHIPS: Array<{
  text: string;
  partySize: number;
  budgetInr: number;
  mood?: string;
}> = [
  {
    text: "Perfect Saturday evening in Mumbai for a couple, budget ₹5,000",
    partySize: 2,
    budgetInr: 5000,
    mood: "date-night",
  },
  {
    text: "Find something exciting in Mumbai under ₹2,000 this Saturday",
    partySize: 2,
    budgetInr: 2000,
    mood: "adventure",
  },
  {
    text: "Plan a birthday celebration for 6 friends in Bandra under ₹8,000",
    partySize: 6,
    budgetInr: 8000,
    mood: "fun-with-friends",
  },
  {
    text: "Sunday activities my parents and children can enjoy together",
    partySize: 4,
    budgetInr: 4500,
    mood: "relax-unwind",
  },
];

const NEIGHBORHOODS = [
  "All Mumbai",
  "Bandra West",
  "Lower Parel",
  "Colaba",
  "Kala Ghoda",
  "Juhu",
  "Andheri West",
  "Powai",
  "Worli",
];

const CATEGORIES = [
  { id: "ALL", label: "All" },
  { id: "DINING", label: "Dining" },
  { id: "EVENTS", label: "Events" },
  { id: "MOVIES", label: "Movies" },
  { id: "SPORTS", label: "Sports" },
  { id: "ACTIVITIES", label: "Activities" },
  { id: "STAYS", label: "Stays" },
];

const BUDGET_CAPS = [
  { label: "Any budget", value: "" },
  { label: "Under ₹1,500", value: "1500" },
  { label: "Under ₹2,500", value: "2500" },
  { label: "Under ₹4,000", value: "4000" },
  { label: "Under ₹7,000", value: "7000" },
];

interface HomeExperienceOSProps {
  initialItinerary: ItineraryData | null;
  initialExperiences: DiscoveredExperience[];
  initialOpenTables?: GroupPlanData[];
  initialPrompt?: string;
  initialQuery?: string;
}

export function HomeExperienceOS({
  initialItinerary,
  initialExperiences,
  initialOpenTables = [],
  initialPrompt,
  initialQuery,
}: HomeExperienceOSProps) {
  const router = useRouter();
  const { user } = useAuth();
  const timelineRef = useRef<HTMLElement | null>(null);
  const discoveryRef = useRef<HTMLElement | null>(null);

  // Planner state
  const [prompt, setPrompt] = useState(
    initialPrompt || "Perfect Saturday evening in Mumbai for a couple, budget ₹5,000"
  );
  const [partySize, setPartySize] = useState(2);
  const [budgetInr, setBudgetInr] = useState(5000);
  // Party and budget come from the typed request unless the person changed the fields
  // after their latest edit to it; then the fields win. Latest input wins.
  const [partyPinned, setPartyPinned] = useState(false);
  const [budgetPinned, setBudgetPinned] = useState(false);
  const [conciergeMood, setConciergeMood] = useState<string | undefined>(undefined);
  const [itinerary, setItinerary] = useState<ItineraryData | null>(initialItinerary);
  const [generatingPlan, setGeneratingPlan] = useState(false);
  const [verifyingLive, setVerifyingLive] = useState(false);
  const [creatingGroupPlan, setCreatingGroupPlan] = useState(false);
  const [conciergeError, setConciergeError] = useState<string | null>(null);

  // Discovery state
  const [experiences, setExperiences] = useState<DiscoveredExperience[]>(initialExperiences);
  const [loadingDiscover, setLoadingDiscover] = useState(false);
  const [searchQuery, setSearchQuery] = useState(initialQuery || "");
  const [selectedMood, setSelectedMood] = useState<string>("ALL");
  const [selectedCategory, setSelectedCategory] = useState<string>("ALL");
  const [selectedNeighborhood, setSelectedNeighborhood] = useState<string>("All Mumbai");
  const [radiusKm, setRadiusKm] = useState<number>(25);
  const [maxBudget, setMaxBudget] = useState<string>("");
  const [fromCache, setFromCache] = useState(false);
  const [discoverError, setDiscoverError] = useState<string | null>(null);

  // Drawers / checkout state
  const [compareExperienceId, setCompareExperienceId] = useState<string | null>(null);
  const [checkoutState, setCheckoutState] = useState<{
    offer: ComparedOffer;
    experience: ExperienceSummary;
    quantity: number;
  } | null>(null);
  const [bookingStopLoadingId, setBookingStopLoadingId] = useState<string | null>(null);

  // Open Social Tables (anti-loneliness meetups)
  const [openTables, setOpenTables] = useState<GroupPlanData[]>(initialOpenTables);
  const [joinTableSlug, setJoinTableSlug] = useState<string | null>(null);
  const [joinName, setJoinName] = useState("");
  const [joinIntro, setJoinIntro] = useState("");
  const [joiningSlug, setJoiningSlug] = useState<string | null>(null);
  const [joinFeedback, setJoinFeedback] = useState<{ slug: string; ok: boolean; text: string } | null>(null);

  // Waitlist state
  const [waitlistName, setWaitlistName] = useState("");
  const [waitlistEmail, setWaitlistEmail] = useState("");
  const [waitlistNeighborhood, setWaitlistNeighborhood] = useState("Bandra West");
  const [waitlistMood, setWaitlistMood] = useState("date-night");
  const [waitlistStatus, setWaitlistStatus] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);
  const [waitlistSubmitting, setWaitlistSubmitting] = useState(false);
  const [showAllExperiences, setShowAllExperiences] = useState(false);

  // Fetch initial itinerary client-side if SSR missed it
  useEffect(() => {
    if (initialItinerary) return;
    let active = true;
    async function loadInitialItinerary() {
      try {
        const res = await fetch("/api/concierge", { cache: "no-store" });
        if (!res.ok) return;
        const data = (await res.json()) as { itineraries?: ItineraryData[] };
        if (active && data.itineraries && data.itineraries.length > 0) {
          setItinerary(data.itineraries[0]);
        }
      } catch {
        // Silent fallback
      }
    }
    void loadInitialItinerary();
    return () => {
      active = false;
    };
  }, [initialItinerary]);

  const runDiscovery = useCallback(
    async (overrides?: {
      q?: string;
      mood?: string;
      category?: string;
      neighborhood?: string;
      radiusKm?: number;
      maxBudget?: string;
    }) => {
      const q = overrides?.q ?? searchQuery;
      const mood = overrides?.mood ?? selectedMood;
      const category = overrides?.category ?? selectedCategory;
      const neighborhood = overrides?.neighborhood ?? selectedNeighborhood;
      const rad = overrides?.radiusKm ?? radiusKm;
      const budget = overrides?.maxBudget ?? maxBudget;

      setLoadingDiscover(true);
      setDiscoverError(null);
      try {
        const params = new URLSearchParams();
        if (q.trim()) params.set("q", q.trim());
        if (mood && mood !== "ALL") params.set("mood", mood);
        if (category && category !== "ALL") params.set("category", category);
        if (neighborhood && neighborhood !== "All Mumbai") {
          params.set("neighborhood", neighborhood);
        }
        params.set("radiusKm", String(rad));
        params.set("partySize", String(partySize));
        if (budget) params.set("maxBudget", budget);

        const res = await fetch(`/api/discover?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          items?: DiscoveredExperience[];
          fromCache?: boolean;
          error?: string;
        };

        if (!res.ok) {
          setDiscoverError(data.error || "Failed to query unified discovery.");
          return;
        }
        setExperiences(data.items ?? []);
        setFromCache(Boolean(data.fromCache));
      } catch {
        setDiscoverError("Network error querying unified Mumbai catalog.");
      } finally {
        setLoadingDiscover(false);
      }
    },
    [searchQuery, selectedMood, selectedCategory, selectedNeighborhood, radiusKm, maxBudget, partySize]
  );

  // "Plan this: …" / "Customize this plan" links carry a prompt. Build that plan on
  // arrival instead of showing the curated one with the request sitting unrun in the box.
  const ranLinkedPromptRef = useRef(false);
  useEffect(() => {
    if (!initialPrompt || ranLinkedPromptRef.current) return;
    ranLinkedPromptRef.current = true;
    void handleGeneratePlan();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once, for the linked prompt only
  }, [initialPrompt]);

  // Re-run discovery when user auth or preference profile changes
  const authSignature = `${user?.id ?? "anon"}:${user?.preferenceProfile?.updatedAt ?? ""}`;
  const prevAuthSigRef = useRef(authSignature);

  useEffect(() => {
    if (prevAuthSigRef.current === authSignature && initialExperiences.length > 0) {
      return;
    }
    prevAuthSigRef.current = authSignature;
    let active = true;

    async function syncDiscoveryForAuth() {
      const params = new URLSearchParams();
      if (searchQuery.trim()) params.set("q", searchQuery.trim());
      if (selectedMood && selectedMood !== "ALL") params.set("mood", selectedMood);
      if (selectedCategory && selectedCategory !== "ALL") params.set("category", selectedCategory);
      if (selectedNeighborhood && selectedNeighborhood !== "All Mumbai") {
        params.set("neighborhood", selectedNeighborhood);
      }
      params.set("radiusKm", String(radiusKm));
      params.set("partySize", String(partySize));
      if (maxBudget) params.set("maxBudget", maxBudget);

      try {
        const res = await fetch(`/api/discover?${params.toString()}`, {
          cache: "no-store",
        });
        const data = (await res.json()) as {
          items?: DiscoveredExperience[];
          fromCache?: boolean;
        };
        if (active && res.ok) {
          setExperiences(data.items ?? []);
          setFromCache(Boolean(data.fromCache));
        }
      } catch {
        // Silent background refresh fallback
      }
    }

    void syncDiscoveryForAuth();
    return () => {
      active = false;
    };
  }, [
    authSignature,
    initialExperiences.length,
    maxBudget,
    partySize,
    radiusKm,
    searchQuery,
    selectedCategory,
    selectedMood,
    selectedNeighborhood,
  ]);

  async function handleGeneratePlan(
    e?: FormEvent,
    override?: { prompt: string; partySize: number; budgetInr: number; mood?: string }
  ) {
    if (e) e.preventDefault();
    const activePrompt = (override?.prompt ?? prompt).trim();
    const activePartySize = override ? override.partySize : partyPinned ? partySize : undefined;
    const activeBudgetInr = override
      ? override.budgetInr
      : budgetPinned && Number.isFinite(budgetInr) && budgetInr >= 500
        ? Math.min(100000, Math.round(budgetInr))
        : undefined;
    const activeMood = override ? override.mood : conciergeMood;

    if (activePrompt.length < 3) {
      setConciergeError("Please enter a short description of your plan.");
      return;
    }

    setGeneratingPlan(true);
    setConciergeError(null);
    try {
      const res = await fetch("/api/concierge", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          prompt: activePrompt,
          partySize: activePartySize,
          budgetInr: activeBudgetInr,
          mood: activeMood,
        }),
      });
      const data = (await res.json()) as { itinerary?: ItineraryData; error?: string };
      if (!res.ok || !data.itinerary) {
        setConciergeError(data.error || "Failed to generate itinerary.");
        return;
      }
      setItinerary(data.itinerary);
      // Show what we understood, so "6 friends under ₹8,000" visibly becomes 6 guests / ₹8,000
      setPartySize(data.itinerary.partySize);
      setBudgetInr(data.itinerary.budgetInr);
      timelineRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    } catch {
      setConciergeError("Network error. Please try again.");
    } finally {
      setGeneratingPlan(false);
    }
  }

  async function handleVerifyLiveAvailability() {
    if (!itinerary) return;
    setVerifyingLive(true);
    setConciergeError(null);
    try {
      const res = await fetch(`/api/itineraries/${encodeURIComponent(itinerary.id)}/verify-live`, {
        method: "POST",
      });
      const data = (await res.json()) as {
        itinerary?: ItineraryData;
        allStopsAvailable?: boolean;
        error?: string;
      };
      if (!res.ok || !data.itinerary) {
        setConciergeError(data.error || "Could not check availability right now.");
        return;
      }
      setItinerary(data.itinerary);
    } catch {
      setConciergeError("Network error while checking availability.");
    } finally {
      setVerifyingLive(false);
    }
  }

  async function handleTurnIntoGroupPlan() {
    if (!itinerary) return;
    setCreatingGroupPlan(true);
    setConciergeError(null);
    try {
      const budgetPerPerson = Math.max(
        350,
        Math.round(itinerary.budgetInr / Math.max(1, itinerary.partySize))
      );
      const res = await fetch("/api/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: itinerary.title,
          targetDateLabel: "This Weekend",
          budgetPerPersonInr: budgetPerPerson,
          partySize: Math.max(2, itinerary.partySize),
          creatorName: user?.name?.split(" ")[0] || "Mumbai Host",
          itineraryId: itinerary.id,
        }),
      });
      const data = (await res.json()) as { plan?: { slug: string }; error?: string };
      if (!res.ok || !data.plan) {
        setConciergeError(data.error || "Could not create group plan.");
        return;
      }
      router.push(`/plans/${data.plan.slug}`);
    } catch {
      setConciergeError("Network error creating group plan.");
    } finally {
      setCreatingGroupPlan(false);
    }
  }

  async function handleBookStop(stopExperience: ExperienceSummary) {
    setBookingStopLoadingId(stopExperience.id);
    try {
      const res = await fetch(
        `/api/experiences/${encodeURIComponent(stopExperience.id)}/live-offers`,
        { cache: "no-store" }
      );
      const data = (await res.json()) as { offers?: ComparedOffer[] };
      const bestUnified = data.offers?.find((o) => o.supportsUnifiedCheckout);
      if (bestUnified) {
        setCheckoutState({
          offer: bestUnified,
          experience: stopExperience,
          quantity: itinerary?.partySize ?? partySize,
        });
      } else {
        setCompareExperienceId(stopExperience.id);
      }
    } catch {
      setCompareExperienceId(stopExperience.id);
    } finally {
      setBookingStopLoadingId(null);
    }
  }

  function handleMoodCardClick(moodId: string, samplePrompt: string) {
    const nextMood = selectedMood === moodId ? "ALL" : moodId;
    setSelectedMood(nextMood);
    setConciergeMood(nextMood === "ALL" ? undefined : nextMood);
    setPrompt(samplePrompt);
    setPartyPinned(false);
    setBudgetPinned(false);
    const matchedChip = PROMPT_CHIPS.find((c) => c.mood === moodId);
    if (matchedChip) {
      setPartySize(matchedChip.partySize);
      setBudgetInr(matchedChip.budgetInr);
    }
    void runDiscovery({ mood: nextMood });
  }

  async function handleJoinOpenTable(slug: string, e: FormEvent) {
    e.preventDefault();
    const guestName = (joinName.trim() || user?.name?.split(" ")[0] || "").trim();
    if (guestName.length < 2) {
      setJoinFeedback({ slug, ok: false, text: "Enter your name to claim a seat." });
      return;
    }
    setJoiningSlug(slug);
    setJoinFeedback(null);
    try {
      const res = await fetch(`/api/plans/${encodeURIComponent(slug)}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName,
          introNote: joinIntro.trim() || "Joining solo to meet new people in Mumbai!",
          seatsReserved: 1,
        }),
      });
      const data = (await res.json()) as { plan?: GroupPlanData; error?: string };
      if (!res.ok || !data.plan) {
        setJoinFeedback({ slug, ok: false, text: data.error || "Could not join table." });
        return;
      }
      setOpenTables((prev) => prev.map((t) => (t.slug === slug ? data.plan! : t)));
      setJoinFeedback({
        slug,
        ok: true,
        text: `Seat claimed for ${guestName}! Open the room to vote or chat.`,
      });
      setJoinTableSlug(null);
      setJoinIntro("");
    } catch {
      setJoinFeedback({ slug, ok: false, text: "Network error claiming seat." });
    } finally {
      setJoiningSlug(null);
    }
  }

  async function handleWaitlistSubmit(e: FormEvent) {
    e.preventDefault();
    setWaitlistSubmitting(true);
    setWaitlistStatus(null);
    try {
      const res = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: waitlistName,
          email: waitlistEmail,
          preferredNeighborhood: waitlistNeighborhood,
          primaryMood: waitlistMood,
        }),
      });
      const data = (await res.json()) as { emailed?: boolean; error?: string };
      if (!res.ok) {
        setWaitlistStatus({
          ok: false,
          message: data.error || "Please provide a valid name and email.",
        });
        return;
      }
      setWaitlistStatus({
        ok: true,
        message: data.emailed
          ? "You're in! Check your inbox for ₹200 off (FREEZME200) and this weekend's best Mumbai plans."
          : "You're in! Use code FREEZME200 at checkout for ₹200 off bookings ₹999+.",
      });
      setWaitlistName("");
      setWaitlistEmail("");
    } catch {
      setWaitlistStatus({
        ok: false,
        message: "Failed to register early access right now.",
      });
    } finally {
      setWaitlistSubmitting(false);
    }
  }

  const budgetUsagePct = itinerary
    ? Math.min(100, Math.round((itinerary.estimatedTotalInr / Math.max(1, itinerary.budgetInr)) * 100))
    : 0;

  return (
    <div className="pb-10">
      {/* SECTION 1: HERO + PLAN BUILDER + MOOD CARDS */}
      <section className="mx-auto max-w-7xl px-4 pt-5 pb-12 sm:px-6 sm:pt-8 lg:px-8 lg:pt-12">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          {/* Left Column: Editorial Headline + Just Ask Freezme */}
          <div className="lg:col-span-7 space-y-4 sm:space-y-6 animate-editorial-enter">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-mono-data border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
                Mumbai · Plan &amp; book tonight
              </span>
              <span className="hidden text-xs font-medium text-[#5A544C] sm:inline">
                Verified Mumbai venues · Live seat availability
              </span>
            </div>

            <h1 className="font-serif-display text-4xl sm:text-6xl lg:text-[68px] leading-[1.02] tracking-tight text-[#141312]">
              What&apos;s the plan? Tell us what you&apos;re in the{" "}
              <em className="italic text-[#D94E28]">mood</em> for.
            </h1>

            <p className="max-w-2xl text-sm sm:text-lg leading-relaxed text-[#5A544C]">
              Tell us the vibe, your group and your budget. Freezme turns it into one evening plan with
              real slots you can book in a single payment, and share with friends.
            </p>

            {/* Planner: describe your evening */}
            <form
              noValidate
              onSubmit={(e) => void handleGeneratePlan(e)}
              className="border border-[#141312] bg-white p-4 sm:p-5 shadow-[6px_6px_0px_#E5DDD0]"
            >
              <div className="flex items-center justify-between mb-2.5">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-[0.14em] text-[#D94E28]">
                  <Compass className="h-3.5 w-3.5" />
                  Describe your evening
                </span>
                <span className="font-mono-data text-[11px] text-[#5A544C]">
                  Real slots · Real prices
                </span>
              </div>

              <div className="space-y-3">
                <textarea
                  rows={2}
                  value={prompt}
                  onChange={(e) => {
                    setPrompt(e.target.value);
                    setPartyPinned(false);
                    setBudgetPinned(false);
                  }}
                  placeholder="Describe your evening, neighborhood, mood, or crew..."
                  aria-label="Describe your ideal Mumbai plan"
                  className="w-full resize-none border border-[#E5DDD0] bg-[#FAF7F2] px-3.5 py-2.5 text-sm text-[#141312] placeholder:text-[#5A544C]/65"
                />

                <div className="flex flex-wrap items-center gap-3">
                  <label className="flex items-center gap-2 border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#5A544C]">
                    <Users className="h-3.5 w-3.5 text-[#D94E28]" />
                    <span>Party</span>
                    <select
                      value={partySize}
                      onChange={(e) => {
                        setPartySize(Number(e.target.value));
                        setPartyPinned(true);
                      }}
                      className="font-mono-data bg-transparent font-semibold text-[#141312]"
                      aria-label="Party size"
                    >
                      {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12].map((n) => (
                        <option key={n} value={n}>
                          {n} {n === 1 ? "guest" : "guests"}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex items-center gap-2 border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-medium text-[#5A544C]">
                    <span>Budget ₹</span>
                    <input
                      type="number"
                      min={500}
                      max={100000}
                      step={500}
                      value={budgetInr}
                      onChange={(e) => {
                        setBudgetInr(Number(e.target.value));
                        setBudgetPinned(true);
                      }}
                      className="font-mono-data w-20 bg-transparent font-semibold text-[#141312]"
                      aria-label="Total budget in INR"
                    />
                  </label>

                  <button
                    type="submit"
                    disabled={generatingPlan}
                    className="ml-auto inline-flex items-center justify-center gap-2 bg-[#D94E28] px-5 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
                  >
                    {generatingPlan ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Compass className="h-4 w-4" />
                    )}
                    Build Mumbai Plan
                  </button>
                </div>
                <p className="text-[11px] text-[#5A544C]">
                  We pick up the group size and budget from what you type. Change them above to override.
                </p>

                {/* 4 Clickable Prompt Chips */}
                <div className="pt-1">
                  <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#5A544C]">
                    Try a curated Mumbai prompt:
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {PROMPT_CHIPS.map((chip) => (
                      <button
                        key={chip.text}
                        type="button"
                        onClick={() => {
                          setPrompt(chip.text);
                          setPartySize(chip.partySize);
                          setBudgetInr(chip.budgetInr);
                          setPartyPinned(false);
                          setBudgetPinned(false);
                          setConciergeMood(chip.mood);
                          void handleGeneratePlan(undefined, {
                            prompt: chip.text,
                            partySize: chip.partySize,
                            budgetInr: chip.budgetInr,
                            mood: chip.mood,
                          });
                        }}
                        className="border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1 text-left text-[11px] font-medium text-[#141312] transition hover:border-[#D94E28] hover:bg-white"
                      >
                        &ldquo;{chip.text}&rdquo;
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </form>
          </div>

          {/* Right Column: 4 Visual Mood Cards */}
          <div className="lg:col-span-5">
            <div className="mb-3 flex items-center justify-between">
              <span className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#5A544C]">
                Or start from a mood
              </span>
              {selectedMood !== "ALL" && (
                <button
                  type="button"
                  onClick={() => {
                    setSelectedMood("ALL");
                    setConciergeMood(undefined);
                    void runDiscovery({ mood: "ALL" });
                  }}
                  className="text-xs font-semibold text-[#D94E28] hover:underline"
                >
                  Clear mood
                </button>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              {MOOD_CARDS.map((card) => {
                const active = selectedMood === card.id;
                return (
                  <button
                    key={card.id}
                    type="button"
                    onClick={() => handleMoodCardClick(card.id, card.samplePrompt)}
                    className={`group relative overflow-hidden border text-left transition ${
                      active
                        ? "border-[#D94E28] ring-2 ring-[#D94E28]"
                        : "border-[#E5DDD0] hover:border-[#141312]"
                    }`}
                  >
                    <div className="relative aspect-[4/3] w-full bg-[#1A2130]">
                      <Image
                        src={card.image}
                        alt={card.label}
                        fill
                        className="object-cover transition duration-500 group-hover:scale-105"
                        sizes="(max-width: 768px) 50vw, 260px"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-[#141312]/90 via-[#141312]/25 to-transparent" />
                      {active && (
                        <span className="absolute top-2.5 right-2.5 bg-[#D94E28] px-2 py-0.5 font-mono-data text-[10px] font-semibold uppercase text-white">
                          Active
                        </span>
                      )}
                      <div className="absolute bottom-2.5 left-2.5 right-2.5">
                        <p className="font-serif-display text-xl sm:text-2xl text-[#FAF7F2] leading-tight">
                          {card.label}
                        </p>
                        <p className="mt-0.5 text-[11px] leading-snug text-[#FAF7F2]/80 line-clamp-2">
                          {card.tagline}
                        </p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </section>

      {/* SECTION 2: COMPLETE PLAN TIMELINE SHOWCASE (DEEP MIDNIGHT INDIGO #1A2130) */}
      <section ref={timelineRef} className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8">
        <div className="dusk-concierge-bg border border-[#1A2130] p-6 sm:p-8 text-[#FAF7F2] shadow-xl">
          {itinerary ? (
            <div className="space-y-6">
              {/* Timeline Header */}
              <div className="flex flex-col gap-5 border-b border-white/15 pb-6 lg:flex-row lg:items-end lg:justify-between">
                <div className="space-y-2 max-w-2xl">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono-data border border-[#C98A2C]/40 bg-[#C98A2C]/15 px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-[#F4D08A]">
                      Complete Plan Timeline
                    </span>
                    {itinerary.isLiveVerified ? (
                      <span className="inline-flex items-center gap-1 bg-[#E6F4EE] px-2.5 py-0.5 text-[11px] font-semibold text-[#236B4E]">
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Venue-confirmed slots
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 border border-[#C98A2C]/50 bg-[#C98A2C]/20 px-2.5 py-0.5 text-[11px] font-semibold text-[#F4D08A]">
                        Estimated prices
                      </span>
                    )}
                  </div>

                  <h2 className="font-serif-display text-3xl sm:text-4xl text-white">
                    {itinerary.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#FAF7F2]/80">{itinerary.summary}</p>
                </div>

                {/* Budget Gauge */}
                <div className="w-full lg:w-80 border border-white/15 bg-white/5 p-4 space-y-2">
                  <div className="flex items-baseline justify-between">
                    <span className="text-xs uppercase tracking-wider text-[#FAF7F2]/70">
                      Party ({itinerary.partySize}) Total
                    </span>
                    <span className="font-mono-data text-lg font-semibold text-white">
                      {formatInr(itinerary.estimatedTotalInr)}{" "}
                      <span className="text-xs font-normal text-[#FAF7F2]/60">
                        / {formatInr(itinerary.budgetInr)}
                      </span>
                    </span>
                  </div>
                  <div className="h-2 w-full bg-white/10 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-500 ${
                        itinerary.estimatedTotalInr <= itinerary.budgetInr
                          ? "bg-[#236B4E]"
                          : "bg-[#D94E28]"
                      }`}
                      style={{ width: `${budgetUsagePct}%` }}
                    />
                  </div>
                  <p className="font-mono-data text-[11px] text-[#FAF7F2]/70">
                    {itinerary.estimatedTotalInr <= itinerary.budgetInr
                      ? `${formatInr(itinerary.budgetInr - itinerary.estimatedTotalInr)} under budget`
                      : `${formatInr(itinerary.estimatedTotalInr - itinerary.budgetInr)} above cap`}
                  </p>
                </div>
              </div>

              {conciergeError && (
                <div className="border border-[#D94E28] bg-[#D94E28]/20 px-4 py-2.5 text-xs font-medium text-[#FAF7F2]">
                  {conciergeError}
                </div>
              )}

              {/* Stops Grid */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                {itinerary.stops.map((stop) => (
                  <div
                    key={stop.id}
                    className="flex flex-col justify-between border border-white/15 bg-white/[0.04] p-4 transition hover:border-white/30"
                  >
                    <div className="space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="font-mono-data text-xs font-semibold text-[#C98A2C]">
                          0{stop.stepOrder} · {stop.timeLabel}
                        </span>
                        <span className="font-mono-data text-sm font-semibold text-white">
                          {formatInr(stop.estimatedCostInr)}
                        </span>
                      </div>

                      <div className="relative h-36 w-full overflow-hidden bg-[#141312]">
                        <Image
                          src={stop.experience.imageUrl}
                          alt={stop.experience.title}
                          fill
                          className="object-cover"
                          sizes="(max-width: 768px) 100vw, 360px"
                        />
                        <span className="absolute bottom-2 left-2 bg-[#141312]/85 px-2 py-0.5 font-mono-data text-[10px] text-[#FAF7F2]">
                          {stop.experience.neighborhood}
                        </span>
                      </div>

                      <div>
                        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D94E28]">
                          {stop.roleLabel}
                        </p>
                        <h3 className="font-serif-display mt-0.5 text-2xl leading-tight text-white">
                          {stop.experience.title}
                        </h3>
                        <p className="mt-1.5 text-xs leading-relaxed text-[#FAF7F2]/75">
                          {stop.rationale}
                        </p>
                      </div>
                    </div>

                    <div className="mt-4 flex flex-wrap gap-2 border-t border-white/10 pt-3">
                      <button
                        type="button"
                        onClick={() => setCompareExperienceId(stop.experienceId)}
                        className="flex-1 border border-white/25 px-3 py-2 text-xs font-semibold text-[#FAF7F2] transition hover:border-white hover:bg-white/10"
                      >
                        Details &amp; slots
                      </button>
                      {!stop.slotId && externalListingsFor(stop.experience.freezmeId)[0] ? (
                        <ExternalBookingLink
                          listing={externalListingsFor(stop.experience.freezmeId)[0]}
                          freezmeId={stop.experience.freezmeId}
                          placement="plan-stop"
                          variant="small"
                          className="flex-1"
                        />
                      ) : (
                      <button
                        type="button"
                        disabled={bookingStopLoadingId === stop.experienceId}
                        onClick={() => void handleBookStop(stop.experience)}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#D94E28] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
                      >
                        {bookingStopLoadingId === stop.experienceId ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <>
                            Book Stop
                            <ArrowRight className="h-3.5 w-3.5" />
                          </>
                        )}
                      </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>

              {/* Bottom Action Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-5">
                <p className="font-mono-data text-xs text-[#FAF7F2]/70">
                  Prompt: &ldquo;{itinerary.prompt}&rdquo;
                </p>

                <div className="flex flex-wrap items-center gap-3">
                  <BookPlanButton
                    key={itinerary.id}
                    stops={itinerary.stops.map((stop) => ({
                      id: stop.id,
                      timeLabel: stop.timeLabel,
                      experience: stop.experience,
                    }))}
                    partySize={itinerary.partySize}
                    planTitle={itinerary.title}
                    className="inline-flex items-center gap-2 bg-[#D94E28] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-[#B93D1B]"
                  />
                  <button
                    type="button"
                    disabled={verifyingLive}
                    onClick={() => void handleVerifyLiveAvailability()}
                    className="inline-flex items-center gap-2 border border-white/30 bg-white/10 px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-white/20 disabled:opacity-60"
                  >
                    {verifyingLive ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <RefreshCw className="h-3.5 w-3.5 text-[#4CE0A3]" />
                    )}
                    Check availability
                  </button>

                  <button
                    type="button"
                    disabled={creatingGroupPlan}
                    onClick={() => void handleTurnIntoGroupPlan()}
                    className="inline-flex items-center gap-2 bg-[#C98A2C] px-4 py-2.5 text-xs font-bold text-[#141312] transition hover:bg-[#dca245] disabled:opacity-60"
                  >
                    {creatingGroupPlan ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Vote className="h-3.5 w-3.5" />
                    )}
                    Turn into Group Plan (Vote)
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="py-10 text-center space-y-2">
              <p className="font-serif-display text-2xl">Loading Mumbai Curated Itinerary...</p>
              <p className="text-xs text-[#FAF7F2]/70">
                Enter any evening idea above to build a multi-stop plan.
              </p>
            </div>
          )}
        </div>
      </section>

      {/* SECTION 2B: GOING SOLO? OPEN SOCIAL TABLES (ANTI-LONELINESS WEDGE) */}
      {openTables.length > 0 && (
        <section className="mx-auto max-w-7xl px-4 pb-14 sm:px-6 lg:px-8 space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5DDD0] pb-4">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.18em] text-[#D94E28]">
                Go Out · Meet People · Zero Awkward Small Talk
              </p>
              <h2 className="font-serif-display mt-1 text-3xl sm:text-4xl text-[#141312]">
                Going Solo? Claim a Seat at an Open Mumbai Table
              </h2>
            </div>

            <Link
              href="/plans?filter=open"
              className="inline-flex items-center gap-1.5 border border-[#141312] bg-white px-4 py-2 text-xs font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white self-start sm:self-auto"
            >
              Browse All Open Tables
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
            {openTables.map((table) => {
              const members = table.participants ?? [];
              const filledSeats = members.reduce((sum, p) => sum + p.seatsReserved, 0);
              const spotsLeft = Math.max(0, table.partySize - filledSeats);
              const leadExp = table.items[0]?.experience;
              const isJoinOpen = joinTableSlug === table.slug;

              return (
                <article
                  key={table.id}
                  className="flex flex-col justify-between border border-[#E5DDD0] bg-white p-5 transition hover:border-[#D94E28]/60 hover:shadow-md"
                >
                  <div className="space-y-3.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono-data border border-[#236B4E]/30 bg-[#E6F4EE] px-2 py-0.5 text-[10px] font-bold uppercase text-[#236B4E]">
                        {spotsLeft > 0 ? `${spotsLeft} seats open` : "Table Full"}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-data text-[10px] uppercase text-[#236B4E]">
                        <ShieldCheck className="h-3 w-3" />
                        Public Venue
                      </span>
                      <span className="font-mono-data text-xs font-semibold text-[#141312]">
                        {filledSeats}/{table.partySize} joined
                      </span>
                    </div>

                    <div>
                      <p className="text-[11px] font-semibold uppercase tracking-wider text-[#D94E28]">
                        {table.meetupVibe || "Solo-Friendly Mumbai Meetup"}
                      </p>
                      <h3 className="font-serif-display mt-0.5 text-2xl leading-tight text-[#141312]">
                        <Link
                          href={`/plans/${table.slug}`}
                          className="hover:text-[#D94E28] transition"
                        >
                          {table.title}
                        </Link>
                      </h3>
                      <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#5A544C]">
                        <span className="inline-flex items-center gap-1">
                          <Calendar className="h-3.5 w-3.5 text-[#D94E28]" />
                          {table.targetDateLabel}
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5 text-[#141312]" />
                          {table.neighborhood || leadExp?.neighborhood || "Mumbai"}
                        </span>
                      </p>
                      {table.meetingPointNote && (
                        <p className="mt-1.5 text-[11px] text-[#236B4E] line-clamp-1">
                          Meet: {table.meetingPointNote}
                        </p>
                      )}
                    </div>

                    {/* Seat Roster Preview */}
                    <div className="border-t border-[#E5DDD0] pt-3 space-y-2">
                      <p className="font-mono-data text-[10px] uppercase tracking-wider text-[#5A544C]">
                        Who&apos;s Coming
                      </p>
                      <div className="space-y-1.5">
                        {members.slice(0, 3).map((m) => (
                          <div key={m.id} className="flex items-start gap-2 text-xs">
                            <span className="flex h-5 w-5 shrink-0 items-center justify-center bg-[#1A2130] font-mono-data text-[10px] font-bold text-[#FAF7F2]">
                              {m.guestName.slice(0, 1).toUpperCase()}
                            </span>
                            <div className="min-w-0">
                              <span className="font-semibold text-[#141312]">{m.guestName}</span>
                              {m.introNote && (
                                <span className="text-[#5A544C]"> — {m.introNote}</span>
                              )}
                            </div>
                          </div>
                        ))}
                        {members.length > 3 && (
                          <p className="font-mono-data text-[11px] text-[#5A544C]">
                            +{members.length - 3} more going
                          </p>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 border-t border-[#E5DDD0] pt-3 space-y-2.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#5A544C]">Estimated share</span>
                      <span className="font-mono-data font-bold text-[#141312]">
                        {formatInr(table.budgetPerPersonInr)}/pp
                      </span>
                    </div>

                    {joinFeedback?.slug === table.slug && (
                      <p
                        className={`px-2.5 py-1.5 text-[11px] font-medium ${
                          joinFeedback.ok
                            ? "bg-[#E6F4EE] text-[#236B4E]"
                            : "bg-[#D94E28]/10 text-[#B93D1B]"
                        }`}
                      >
                        {joinFeedback.text}
                      </p>
                    )}

                    {isJoinOpen ? (
                      <form
                        onSubmit={(e) => void handleJoinOpenTable(table.slug, e)}
                        className="space-y-2 border border-[#E5DDD0] bg-[#FAF7F2] p-3"
                      >
                        <input
                          type="text"
                          required
                          minLength={2}
                          value={joinName || user?.name?.split(" ")[0] || ""}
                          onChange={(e) => setJoinName(e.target.value)}
                          placeholder="Your first name"
                          className="w-full border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs text-[#141312]"
                        />
                        <input
                          type="text"
                          value={joinIntro}
                          onChange={(e) => setJoinIntro(e.target.value)}
                          placeholder="1-line intro (e.g. New to Bandra!)"
                          className="w-full border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs text-[#141312]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="submit"
                            disabled={joiningSlug === table.slug}
                            className="flex-1 bg-[#D94E28] px-3 py-1.5 text-xs font-semibold text-white"
                          >
                            {joiningSlug === table.slug ? "Joining..." : "Confirm Seat"}
                          </button>
                          <button
                            type="button"
                            onClick={() => setJoinTableSlug(null)}
                            className="border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs text-[#5A544C]"
                          >
                            Cancel
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex gap-2">
                        <button
                          type="button"
                          disabled={spotsLeft === 0}
                          onClick={() => {
                            if (user?.name && !joinName) setJoinName(user.name.split(" ")[0]);
                            setJoinTableSlug(table.slug);
                          }}
                          className="flex-1 inline-flex items-center justify-center gap-1.5 bg-[#D94E28] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-50"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          {spotsLeft > 0 ? "Claim Solo Seat" : "Full"}
                        </button>
                        <Link
                          href={`/plans/${table.slug}`}
                          className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs font-semibold text-[#141312] transition hover:border-[#141312]"
                        >
                          Open Room
                        </Link>
                      </div>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {/* SECTION 3: UNIFIED DISCOVERY EXPLORER */}
      <section ref={discoveryRef} className="mx-auto max-w-7xl px-4 pb-16 sm:px-6 lg:px-8 space-y-6">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between border-b border-[#E5DDD0] pb-4">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.18em] text-[#D94E28]">
              Unified Discovery Engine · Tier 1 + Live Tier 2
            </p>
            <h2 className="font-serif-display mt-1 text-3xl sm:text-4xl text-[#141312]">
              Explore Mumbai Experiences
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-[#5A544C]">
            {user ? (
              <span className="inline-flex items-center gap-1.5 border border-[#C98A2C]/40 bg-[#C98A2C]/12 px-2.5 py-1 font-medium text-[#141312]">
                <Award className="h-3.5 w-3.5 text-[#C98A2C]" />
                Ranked for {user.name.split(" ")[0]}&apos;s Taste Graph
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 border border-[#E5DDD0] bg-white px-2.5 py-1">
                <Compass className="h-3.5 w-3.5 text-[#D94E28]" />
                Sign in for personalized taste ranking
              </span>
            )}
            <span className="font-mono-data border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px]">
              {experiences.length} results {fromCache ? "· cached" : "· live"}
            </span>
          </div>
        </div>

        {/* Filter Controls */}
        <div className="border border-[#E5DDD0] bg-white p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 gap-3 md:grid-cols-12">
            {/* Search input */}
            <div className="md:col-span-5 relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#5A544C]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void runDiscovery();
                  }
                }}
                placeholder="Search comedy, rooftop, kayaking, Bandra, pottery..."
                className="w-full border border-[#E5DDD0] bg-[#FAF7F2] py-2.5 pl-9 pr-3 text-sm text-[#141312] placeholder:text-[#5A544C]/65"
                aria-label="Search Mumbai experiences"
              />
            </div>

            {/* Neighborhood Dropdown */}
            <div className="md:col-span-3">
              <select
                value={selectedNeighborhood}
                onChange={(e) => {
                  const val = e.target.value;
                  setSelectedNeighborhood(val);
                  void runDiscovery({ neighborhood: val });
                }}
                className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Filter by Mumbai neighborhood"
              >
                {NEIGHBORHOODS.map((n) => (
                  <option key={n} value={n}>
                    {n === "All Mumbai" ? "Hub: All Mumbai" : n}
                  </option>
                ))}
              </select>
            </div>

            {/* Max Budget Cap */}
            <div className="md:col-span-2">
              <select
                value={maxBudget}
                onChange={(e) => {
                  const val = e.target.value;
                  setMaxBudget(val);
                  void runDiscovery({ maxBudget: val });
                }}
                className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Maximum party budget"
              >
                {BUDGET_CAPS.map((b) => (
                  <option key={b.label} value={b.value}>
                    {b.label}
                  </option>
                ))}
              </select>
            </div>

            {/* Apply Search Button */}
            <div className="md:col-span-2 flex gap-2">
              <button
                type="button"
                onClick={() => void runDiscovery()}
                className="flex-1 bg-[#141312] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#D94E28]"
              >
                Search
              </button>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedMood("ALL");
                  setSelectedCategory("ALL");
                  setSelectedNeighborhood("All Mumbai");
                  setRadiusKm(25);
                  setMaxBudget("");
                  void runDiscovery({
                    q: "",
                    mood: "ALL",
                    category: "ALL",
                    neighborhood: "All Mumbai",
                    radiusKm: 25,
                    maxBudget: "",
                  });
                }}
                className="border border-[#E5DDD0] px-3 py-2.5 text-xs font-semibold text-[#5A544C] hover:border-[#141312] hover:text-[#141312]"
              >
                Reset
              </button>
            </div>
          </div>

          {/* Radius Slider + Category Pills */}
          <div className="flex flex-col gap-4 border-t border-[#E5DDD0] pt-4 lg:flex-row lg:items-center lg:justify-between">
            <div className="flex flex-wrap gap-1.5">
              {CATEGORIES.map((cat) => {
                const active = selectedCategory === cat.id;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(cat.id);
                      void runDiscovery({ category: cat.id });
                    }}
                    className={`border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-[#141312] bg-[#141312] text-white"
                        : "border-[#E5DDD0] bg-[#FAF7F2] text-[#5A544C] hover:border-[#141312] hover:text-[#141312]"
                    }`}
                  >
                    {cat.label}
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3">
              <SlidersHorizontal className="h-3.5 w-3.5 text-[#D94E28]" />
              <label className="font-mono-data text-xs text-[#5A544C] whitespace-nowrap">
                Radius: <strong className="text-[#141312]">{radiusKm} km</strong>
              </label>
              <input
                type="range"
                min={5}
                max={25}
                step={1}
                value={radiusKm}
                onChange={(e) => {
                  const val = Number(e.target.value);
                  setRadiusKm(val);
                  void runDiscovery({ radiusKm: val });
                }}
                className="dusk-range w-32 sm:w-40"
                aria-label="Search radius in kilometers"
              />
            </div>
          </div>
        </div>

        {/* Discovery Error */}
        {discoverError && (
          <div className="border border-[#D94E28]/40 bg-white p-4 text-sm text-[#B93D1B]">
            {discoverError}
          </div>
        )}

        {/* Experience Cards Grid */}
        {loadingDiscover ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <div key={n} className="border border-[#E5DDD0] bg-white p-4 space-y-3">
                <div className="h-48 w-full animate-pulse bg-[#E5DDD0]/60" />
                <div className="h-5 w-3/4 animate-pulse bg-[#E5DDD0]/60" />
                <div className="h-4 w-full animate-pulse bg-[#E5DDD0]/40" />
              </div>
            ))}
          </div>
        ) : experiences.length === 0 ? (
          <div className="border border-[#E5DDD0] bg-white p-10 text-center space-y-3">
            <p className="font-serif-display text-2xl text-[#141312]">
              No Mumbai experiences match those filters.
            </p>
            <p className="text-sm text-[#5A544C]">
              Try widening your radius slider to 25 km or clearing the budget cap.
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchQuery("");
                setSelectedMood("ALL");
                setSelectedCategory("ALL");
                setSelectedNeighborhood("All Mumbai");
                setRadiusKm(25);
                setMaxBudget("");
                void runDiscovery({
                  q: "",
                  mood: "ALL",
                  category: "ALL",
                  neighborhood: "All Mumbai",
                  radiusKm: 25,
                  maxBudget: "",
                });
              }}
              className="border border-[#141312] bg-[#141312] px-4 py-2 text-xs font-semibold text-white"
            >
              Show All Mumbai Experiences
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {experiences.map((exp, idx) => (
              <article
                key={exp.id}
                // Beyond the first few, cards stay in the page (and its links) but hidden until asked for
                className={`group flex-col justify-between border border-[#E5DDD0] bg-white transition hover:-translate-y-0.5 hover:border-[#141312]/40 hover:shadow-lg ${
                  idx >= DISCOVERY_PREVIEW && !showAllExperiences ? "hidden" : "flex"
                }`}
              >
                <div>
                  {/* Image + Badges */}
                  <Link
                    href={`/experiences/${exp.slug}`}
                    className="relative block aspect-[4/3] w-full overflow-hidden bg-[#1A2130]"
                  >
                    <Image
                      src={exp.imageUrl}
                      alt={exp.title}
                      fill
                      loading={idx < 3 ? "eager" : "lazy"}
                      className="object-cover transition duration-500 group-hover:scale-105"
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 400px"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-[#141312]/70 via-transparent to-[#141312]/25" />

                    <div className="absolute top-3 left-3 flex flex-wrap items-center gap-1.5">
                      <span className="font-mono-data bg-[#141312]/90 px-2 py-0.5 text-[10px] font-medium text-[#FAF7F2]">
                        {exp.freezmeId}
                      </span>
                      <span className="bg-white/95 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#141312]">
                        {exp.category}
                      </span>
                    </div>

                    <div className="absolute top-3 right-3 flex items-center gap-1.5">
                      <span className="font-mono-data bg-[#141312]/85 px-2 py-0.5 text-[10px] text-[#FAF7F2]">
                        {exp.distanceKm} km
                      </span>
                      {exp.reviewCount > 0 && (
                        <span className="inline-flex items-center gap-1 bg-white/95 px-2 py-0.5 font-mono-data text-[10px] font-semibold text-[#141312]">
                          <Star className="h-3 w-3 fill-[#C98A2C] text-[#C98A2C]" />
                          {exp.rating.toFixed(1)}
                        </span>
                      )}
                    </div>

                    {exp.personalizationReason && (
                      <div className="absolute bottom-2.5 left-3 right-3">
                        <span className="inline-flex items-center gap-1 bg-[#C98A2C] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#141312]">
                          <Heart className="h-3 w-3" />
                          Matched to your taste · {exp.personalizationReason}
                        </span>
                      </div>
                    )}
                  </Link>

                  {/* Body */}
                  <div className="p-4 sm:p-5 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#5A544C]">
                      <span className="inline-flex items-center gap-1 font-semibold text-[#D94E28]">
                        <MapPin className="h-3.5 w-3.5" />
                        {exp.neighborhood}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-data text-[11px]">
                        <Clock className="h-3 w-3" />
                        {exp.durationMinutes}m · {exp.subcategory}
                      </span>
                    </div>

                    <h3 className="font-serif-display text-2xl leading-snug text-[#141312]">
                      <Link
                        href={`/experiences/${exp.slug}`}
                        className="hover:text-[#D94E28] transition"
                      >
                        {exp.title}
                      </Link>
                    </h3>
                    <p className="text-xs leading-relaxed text-[#5A544C] line-clamp-2">
                      {exp.subtitle}
                    </p>
                  </div>
                </div>

                {/* Pricing + Actions */}
                <div className="border-t border-[#E5DDD0] bg-[#FAF7F2]/60 p-4 sm:px-5 space-y-3">
                  <div className="flex items-baseline justify-between gap-2">
                    <div>
                      <span className="font-mono-data text-[11px] text-[#5A544C] block">
                        {!exp.hasLiveInventory && exp.externalListings.length > 0
                          ? "Prices on the booking site"
                          : `Est. ${formatInr(exp.indicativePriceInr)}/pp`}
                      </span>
                      {exp.nextSlotLabel && (
                        <span className="font-mono-data text-[11px] text-[#141312] block truncate max-w-[190px]">
                          {exp.nextSlotLabel}
                        </span>
                      )}
                    </div>

                    <div className="text-right">
                      {exp.hasLiveInventory && exp.lowestLivePriceInr !== null ? (
                        <>
                          <span className="inline-flex items-center gap-1 bg-[#E6F4EE] px-2 py-0.5 text-[10px] font-semibold text-[#236B4E]">
                            Live from {formatInr(exp.lowestLivePriceInr)}
                          </span>
                        </>
                      ) : exp.externalListings.length > 0 ? (
                        <span className="text-[11px] font-medium text-[#5A544C]">
                          Booked on {siteNames(exp.externalListings)}
                        </span>
                      ) : (
                        <span className="text-[11px] font-medium text-[#5A544C]">
                          Not open for booking yet
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setCompareExperienceId(exp.id)}
                      className="flex-1 inline-flex items-center justify-center gap-1 border border-[#E5DDD0] bg-white px-3 py-2 text-xs font-semibold text-[#141312] transition hover:border-[#141312]"
                    >
                      <Layers className="h-3.5 w-3.5 text-[#D94E28]" />
                      {exp.hasLiveInventory
                        ? "See slots"
                        : exp.externalListings.length > 0
                          ? "Details"
                          : "Get notified"}
                    </button>
                    {!exp.hasLiveInventory && exp.externalListings[0] ? (
                      <ExternalBookingLink
                        listing={exp.externalListings[0]}
                        freezmeId={exp.freezmeId}
                        placement="card"
                        variant="small"
                      />
                    ) : (
                      <button
                        type="button"
                        onClick={() => setCompareExperienceId(exp.id)}
                        className="inline-flex items-center justify-center gap-1 bg-[#D94E28] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#B93D1B]"
                      >
                        {exp.hasLiveInventory ? "Book seats" : "Details"}
                      </button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
        {experiences.length > DISCOVERY_PREVIEW && !showAllExperiences && (
          <div className="mt-6 flex justify-center">
            <button
              type="button"
              onClick={() => setShowAllExperiences(true)}
              className="border border-[#141312] bg-white px-5 py-3 text-sm font-semibold text-[#141312] transition hover:bg-[#141312] hover:text-white"
            >
              Show all {experiences.length} experiences
            </button>
          </div>
        )}
      </section>

      {/* SECTION 4: WEEKEND PLAN & ₹200 COUPON LEAD MAGNET */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 border border-[#E5DDD0] bg-[#F3ECE1] p-6 sm:p-10 lg:grid-cols-12 lg:items-center">
          <div className="lg:col-span-6 space-y-3">
            <span className="font-mono-data inline-block border border-[#D94E28]/30 bg-white px-2.5 py-0.5 text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Freezme Mumbai · Weekend Dispatch
            </span>
            <h2 className="font-serif-display text-3xl sm:text-4xl text-[#141312]">
              Get This Weekend&apos;s Secret Mumbai Plans + ₹200 Off (FREEZME200)
            </h2>
            <p className="text-sm leading-relaxed text-[#5A544C]">
              Drop your email once and receive instant code{" "}
              <strong className="font-mono-data text-[#141312]">FREEZME200</strong> (₹200 off bookings
              ₹999+) plus the best experiences curated around Bandra, Lower Parel, Colaba &amp;
              Juhu. One use per account.
            </p>
          </div>

          <form
            onSubmit={(e) => void handleWaitlistSubmit(e)}
            className="lg:col-span-6 border border-[#E5DDD0] bg-white p-5 space-y-3"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                required
                minLength={2}
                value={waitlistName}
                onChange={(e) => setWaitlistName(e.target.value)}
                placeholder="Your full name"
                className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Full name for waitlist"
              />
              <input
                type="email"
                required
                value={waitlistEmail}
                onChange={(e) => setWaitlistEmail(e.target.value)}
                placeholder="you@domain.com"
                className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Email for waitlist"
              />
              <select
                value={waitlistNeighborhood}
                onChange={(e) => setWaitlistNeighborhood(e.target.value)}
                className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Preferred Mumbai neighborhood"
              >
                {NEIGHBORHOODS.filter((n) => n !== "All Mumbai").map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
              <select
                value={waitlistMood}
                onChange={(e) => setWaitlistMood(e.target.value)}
                className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Primary mood"
              >
                {MOOD_CARDS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>

            {waitlistStatus && (
              <p
                className={`px-3 py-2 text-xs font-medium ${
                  waitlistStatus.ok
                    ? "bg-[#E6F4EE] text-[#236B4E]"
                    : "bg-[#D94E28]/10 text-[#B93D1B]"
                }`}
              >
                {waitlistStatus.message}
              </p>
            )}

            <button
              type="submit"
              disabled={waitlistSubmitting}
              className="flex w-full items-center justify-center gap-2 bg-[#141312] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#D94E28] disabled:opacity-60"
            >
              {waitlistSubmitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Gift className="h-4 w-4 text-[#C98A2C]" />
              )}
              Send My FREEZME200 Code &amp; Weekend Plan
            </button>
          </form>
        </div>
      </section>

      {/* SUPPLIER COMPARISON DRAWER */}
      <SupplierCompareDrawer
        experienceId={compareExperienceId}
        partySize={partySize}
        onClose={() => setCompareExperienceId(null)}
        onJumpExperience={(nextId) => setCompareExperienceId(nextId)}
        onSelectOffer={(offer, experience) => {
          setCompareExperienceId(null);
          setCheckoutState({
            offer,
            experience,
            quantity: partySize,
          });
        }}
      />

      {/* UNIFIED BOOKING CHECKOUT MODAL: mounted per checkout, so each one starts with the
          plan's party size and none of the previous booking's state */}
      {checkoutState && (
        <BookingCheckoutModal
          key={`${checkoutState.offer.slotId}:${checkoutState.quantity}`}
          offer={checkoutState.offer}
          experience={checkoutState.experience}
          defaultQuantity={checkoutState.quantity}
          onClose={() => setCheckoutState(null)}
          onConfirmed={() => {
            void runDiscovery();
          }}
        />
      )}
    </div>
  );
}
