"use client";

import { useEffect, useMemo, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useParams } from "next/navigation";
import {
  ArrowLeft,
  Copy,
  Check,
  Lock,
  Heart,
  ThumbsUp,
  Ban,
  Plus,
  Users,
  Calendar,
  Trophy,
  Loader2,
  Layers,
  UserPlus,
  ShieldCheck,
  MapPin,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { SupplierCompareDrawer } from "@/components/SupplierCompareDrawer";
import { BookingCheckoutModal } from "@/components/BookingCheckoutModal";
import {
  formatInr,
  type ComparedOffer,
  type DiscoveredExperience,
  type ExperienceSummary,
  type GroupPlanData,
  type GroupPlanItemData,
} from "@/lib/client-types";

function computeScore(item: GroupPlanItemData): {
  score: number;
  loves: number;
  ups: number;
  vetos: number;
} {
  let loves = 0;
  let ups = 0;
  let vetos = 0;
  for (const v of item.votes) {
    if (v.sentiment === "LOVE") loves += 1;
    else if (v.sentiment === "UP") ups += 1;
    else if (v.sentiment === "VETO") vetos += 1;
  }
  return {
    score: loves * 2 + ups - vetos * 2,
    loves,
    ups,
    vetos,
  };
}

interface GroupPlanDetailClientProps {
  slug?: string;
  initialPlan?: GroupPlanData | null;
}

export function GroupPlanDetailClient({
  slug: propSlug,
  initialPlan = null,
}: GroupPlanDetailClientProps) {
  const params = useParams<{ slug: string }>();
  const slug = propSlug || params.slug;
  const { user } = useAuth();

  const [plan, setPlan] = useState<GroupPlanData | null>(initialPlan);
  const [loading, setLoading] = useState(!initialPlan);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const [customVoterName, setCustomVoterName] = useState<string | null>(null);
  const voterName = customVoterName ?? user?.name?.split(" ")[0] ?? "Priya";
  const [voteComments, setVoteComments] = useState<Record<string, string>>({});
  const [votingItemId, setVotingItemId] = useState<string | null>(null);
  const [locking, setLocking] = useState(false);

  // Add option from Mumbai catalog
  const [catalog, setCatalog] = useState<DiscoveredExperience[]>([]);
  const [addExperienceId, setAddExperienceId] = useState("");
  const [addSlotLabel, setAddSlotLabel] = useState("Sat • 8:00 PM");
  const [addingOption, setAddingOption] = useState(false);

  // Join open table state
  const [joinName, setJoinName] = useState("");
  const [joinEmail, setJoinEmail] = useState("");
  const [joinIntro, setJoinIntro] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinStatus, setJoinStatus] = useState<{ ok: boolean; text: string } | null>(null);

  // Supplier Compare & Booking
  const [compareExpId, setCompareExpId] = useState<string | null>(null);
  const [compareQty, setCompareQty] = useState<number | null>(null);
  const [checkoutState, setCheckoutState] = useState<{
    offer: ComparedOffer;
    experience: ExperienceSummary;
    quantity: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const [planRes, catRes] = await Promise.all([
          fetch(`/api/plans/${encodeURIComponent(slug)}`, { cache: "no-store" }),
          fetch("/api/discover?radiusKm=25", { cache: "no-store" }),
        ]);
        const planData = (await planRes.json()) as { plan?: GroupPlanData; error?: string };
        const catData = (await catRes.json()) as { items?: DiscoveredExperience[] };
        if (!active) return;

        if (!planRes.ok || !planData.plan) {
          if (!initialPlan) {
            setError(planData.error || "Group plan not found.");
          }
          return;
        }
        setPlan(planData.plan);
        setCatalog(catData.items ?? []);
      } catch {
        if (active && !initialPlan) {
          setError("Network error loading group voting room.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [slug, initialPlan]);

  const rankedItems = useMemo(() => {
    if (!plan) return [];
    return [...plan.items].sort((a, b) => computeScore(b).score - computeScore(a).score);
  }, [plan]);

  const availableToAdd = useMemo(() => {
    if (!plan) return catalog;
    const existingIds = new Set(plan.items.map((i) => i.experienceId));
    return catalog.filter((c) => !existingIds.has(c.id));
  }, [catalog, plan]);

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard blocked in some browsers
    }
  }

  async function handleVote(itemId: string, sentiment: "LOVE" | "UP" | "VETO") {
    const cleanVoter = voterName.trim() || "Friend";
    setVotingItemId(itemId);
    setError(null);
    try {
      const res = await fetch(`/api/plans/${encodeURIComponent(slug)}/vote`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          groupPlanItemId: itemId,
          voterName: cleanVoter,
          sentiment,
          comment: voteComments[itemId]?.trim() || undefined,
        }),
      });
      const data = (await res.json()) as { plan?: GroupPlanData; error?: string };
      if (!res.ok || !data.plan) {
        setError(data.error || "Could not record vote.");
        return;
      }
      setPlan(data.plan);
      setVoteComments((prev) => ({ ...prev, [itemId]: "" }));
    } catch {
      setError("Network error recording vote.");
    } finally {
      setVotingItemId(null);
    }
  }

  async function handleStatusChange(nextStatus: "LOCKED" | "VOTING" | "BOOKED") {
    setLocking(true);
    setError(null);
    try {
      const res = await fetch(`/api/plans/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = (await res.json()) as { plan?: GroupPlanData; error?: string };
      if (!res.ok || !data.plan) {
        setError(data.error || "Failed to update plan status.");
        return;
      }
      setPlan(data.plan);
    } catch {
      setError("Network error updating plan status.");
    } finally {
      setLocking(false);
    }
  }

  async function handleAddOption(e: FormEvent) {
    e.preventDefault();
    const chosenId = addExperienceId || availableToAdd[0]?.id;
    if (!chosenId) return;
    setAddingOption(true);
    setError(null);
    try {
      const res = await fetch(`/api/plans/${encodeURIComponent(slug)}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          addExperienceId: chosenId,
          timeSlotLabel: addSlotLabel.trim() || "Flexible Evening",
          addedBy: voterName.trim() || "Friend",
        }),
      });
      const data = (await res.json()) as { plan?: GroupPlanData; error?: string };
      if (!res.ok || !data.plan) {
        setError(data.error || "Failed to add option.");
        return;
      }
      setPlan(data.plan);
      setAddExperienceId("");
    } catch {
      setError("Network error adding option.");
    } finally {
      setAddingOption(false);
    }
  }

  async function handleJoinTable(e: FormEvent) {
    e.preventDefault();
    const guestName = (joinName.trim() || voterName.trim() || "").trim();
    if (guestName.length < 2) {
      setJoinStatus({ ok: false, text: "Please enter your name to claim a seat." });
      return;
    }
    setJoining(true);
    setJoinStatus(null);
    try {
      const res = await fetch(`/api/plans/${encodeURIComponent(slug)}/join`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          guestName,
          guestEmail: joinEmail.trim() || undefined,
          introNote: joinIntro.trim() || undefined,
          seatsReserved: 1,
        }),
      });
      const data = (await res.json()) as { plan?: GroupPlanData; error?: string };
      if (!res.ok || !data.plan) {
        setJoinStatus({ ok: false, text: data.error || "Could not claim seat." });
        return;
      }
      setPlan(data.plan);
      setCustomVoterName(guestName);
      setJoinIntro("");
      setJoinEmail("");
      setJoinStatus({ ok: true, text: `Seat reserved for ${guestName}! Welcome to the table.` });
    } catch {
      setJoinStatus({ ok: false, text: "Network error claiming seat." });
    } finally {
      setJoining(false);
    }
  }

  if (loading) {
    return (
      <div className="mx-auto max-w-6xl px-4 py-12 sm:px-6 lg:px-8 space-y-6">
        <div className="h-32 animate-pulse border border-[#E5DDD0] bg-white" />
        <div className="h-64 animate-pulse border border-[#E5DDD0] bg-white" />
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-16 text-center space-y-4">
        <h1 className="font-serif-display text-3xl text-[#141312]">
          {error || "Group plan not found"}
        </h1>
        <Link
          href="/plans"
          className="inline-flex items-center gap-2 border border-[#141312] px-4 py-2 text-xs font-semibold text-[#141312]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          Back to Group Plans
        </Link>
      </div>
    );
  }

  const leadingItem = rankedItems[0];
  const leadingPerPerson = leadingItem?.experience.indicativePriceInr ?? 0;

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Top Breadcrumb & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/plans"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#5A544C] hover:text-[#141312]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Mumbai Group Plans
        </Link>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="inline-flex items-center gap-1.5 border border-[#E5DDD0] bg-white px-3.5 py-2 text-xs font-semibold text-[#141312] transition hover:border-[#141312]"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#236B4E]" />
                Copied Share Link!
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5 text-[#D94E28]" />
                Copy Shareable Link
              </>
            )}
          </button>

          {plan.status === "VOTING" ? (
            <button
              type="button"
              disabled={locking}
              onClick={() => void handleStatusChange("LOCKED")}
              className="inline-flex items-center gap-1.5 bg-[#236B4E] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#1a523c]"
            >
              {locking ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Lock className="h-3.5 w-3.5" />
              )}
              Lock Winning Plan
            </button>
          ) : (
            <button
              type="button"
              disabled={locking}
              onClick={() => void handleStatusChange("VOTING")}
              className="inline-flex items-center gap-1.5 border border-[#141312] bg-white px-4 py-2 text-xs font-semibold text-[#141312]"
            >
              Reopen Voting
            </button>
          )}
        </div>
      </div>

      {/* Plan Hero Card */}
      <section className="dusk-concierge-bg border border-[#1A2130] p-6 sm:p-8 text-[#FAF7F2]">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-mono-data border border-[#C98A2C]/40 bg-[#C98A2C]/15 px-2.5 py-0.5 text-[11px] uppercase tracking-wider text-[#F4D08A]">
                Status: {plan.status}
              </span>
              <span className="font-mono-data text-xs text-[#FAF7F2]/75">
                Host: {plan.creatorName}
              </span>
              {plan.isOpenMeetup && (
                <span className="inline-flex items-center gap-1 bg-[#236B4E] px-2.5 py-0.5 font-mono-data text-[10px] uppercase tracking-wider text-white">
                  <ShieldCheck className="h-3 w-3" />
                  Verified Public Venue
                </span>
              )}
            </div>
            <h1 className="font-serif-display text-3xl sm:text-5xl text-white">{plan.title}</h1>
            <p className="flex flex-wrap items-center gap-4 text-xs text-[#FAF7F2]/80">
              <span className="inline-flex items-center gap-1.5">
                <Calendar className="h-3.5 w-3.5 text-[#D94E28]" />
                {plan.targetDateLabel}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono-data">
                <Users className="h-3.5 w-3.5 text-[#C98A2C]" />
                {plan.partySize} friends
              </span>
              {plan.neighborhood && (
                <span className="inline-flex items-center gap-1.5">
                  <MapPin className="h-3.5 w-3.5 text-[#236B4E]" />
                  {plan.neighborhood}, Mumbai
                </span>
              )}
            </p>
          </div>

          {/* Budget Split Summary */}
          <div className="border border-white/15 bg-white/5 p-4 sm:min-w-[280px] space-y-1.5">
            <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#FAF7F2]/70">
              Group Budget Split
            </span>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-xs text-[#FAF7F2]/80">Target Cap / Person</span>
              <span className="font-mono-data text-lg font-semibold text-white">
                {formatInr(plan.budgetPerPersonInr)}
              </span>
            </div>
            <div className="flex items-baseline justify-between gap-4">
              <span className="text-xs text-[#FAF7F2]/80">Total Crew Pot ({plan.partySize}x)</span>
              <span className="font-mono-data text-sm font-semibold text-[#C98A2C]">
                {formatInr(plan.budgetPerPersonInr * plan.partySize)}
              </span>
            </div>
            {leadingItem && (
              <p className="border-t border-white/15 pt-2 font-mono-data text-[11px] text-[#E6F4EE]">
                #1 Leading: {formatInr(leadingPerPerson)}/pp (
                {leadingPerPerson <= plan.budgetPerPersonInr
                  ? `${formatInr(plan.budgetPerPersonInr - leadingPerPerson)} under cap`
                  : `${formatInr(leadingPerPerson - plan.budgetPerPersonInr)} over cap`}
                )
              </p>
            )}
          </div>
        </div>
      </section>

      {/* Open Social Table Roster & Claim Seat */}
      <section className="grid grid-cols-1 gap-5 border border-[#E5DDD0] bg-white p-5 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
                {plan.isOpenMeetup
                  ? plan.meetupVibe || "Open Social Table · Solo-Friendly"
                  : "Confirmed Table Roster"}
              </p>
              <h2 className="font-serif-display text-2xl text-[#141312]">
                Who&apos;s Coming (
                {(plan.participants ?? []).reduce((s, p) => s + p.seatsReserved, 0)}/{plan.partySize}{" "}
                seats)
              </h2>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {(plan.participants ?? []).map((p) => (
              <div
                key={p.id}
                className="flex items-start gap-2.5 border border-[#E5DDD0] bg-[#FAF7F2] p-3"
              >
                <span className="flex h-7 w-7 shrink-0 items-center justify-center bg-[#1A2130] font-mono-data text-xs font-bold text-[#FAF7F2]">
                  {p.guestName.slice(0, 1).toUpperCase()}
                </span>
                <div className="min-w-0">
                  <p className="text-xs font-bold text-[#141312] truncate">{p.guestName}</p>
                  <p className="text-[11px] text-[#5A544C]">
                    {p.introNote || "Ready for a great Mumbai evening!"}
                  </p>
                </div>
              </div>
            ))}
          </div>

          {/* Safety Charter */}
          <div className="border border-[#236B4E]/30 bg-[#E6F4EE]/55 p-3.5 space-y-1">
            <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#236B4E]">
              <ShieldCheck className="h-4 w-4 shrink-0" />
              Verified Public Venue · Freezme Social Safety Charter
            </p>
            <p className="text-[11px] text-[#141312]/80">
              {plan.meetingPointNote
                ? `Official meeting point: ${plan.meetingPointNote}`
                : "All Freezme Open Tables meet exclusively inside staffed commercial Mumbai venues with zero private-residence meetups."}
            </p>
          </div>
        </div>

        <form
          onSubmit={(e) => void handleJoinTable(e)}
          className="lg:col-span-5 border border-[#E5DDD0] bg-[#FAF7F2] p-4 space-y-3"
        >
          <p className="text-xs font-bold uppercase tracking-wider text-[#141312]">
            Claim Your Seat at This Table
          </p>
          <input
            type="text"
            value={joinName}
            onChange={(e) => setJoinName(e.target.value)}
            placeholder={`Your name (default: ${voterName})`}
            className="w-full border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
          />
          <input
            type="email"
            value={joinEmail}
            onChange={(e) => setJoinEmail(e.target.value)}
            placeholder="Email for instant confirmation (optional)"
            className="w-full border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
          />
          <input
            type="text"
            value={joinIntro}
            onChange={(e) => setJoinIntro(e.target.value)}
            placeholder="Quick intro (e.g. New to Bandra, love comedy!)"
            className="w-full border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
          />
          {joinStatus && (
            <p
              className={`px-2.5 py-1.5 text-[11px] font-medium ${
                joinStatus.ok ? "bg-[#E6F4EE] text-[#236B4E]" : "bg-[#D94E28]/10 text-[#B93D1B]"
              }`}
            >
              {joinStatus.text}
            </p>
          )}
          <button
            type="submit"
            disabled={joining}
            className="flex w-full items-center justify-center gap-1.5 bg-[#D94E28] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
          >
            {joining ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <UserPlus className="h-3.5 w-3.5" />
            )}
            Reserve 1 Seat &amp; Join Crew
          </button>
        </form>
      </section>

      {/* Voter Identity Bar */}
      <section className="flex flex-col gap-3 border border-[#E5DDD0] bg-white p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <label
            htmlFor="voter-identity"
            className="text-xs font-bold uppercase tracking-wider text-[#141312]"
          >
            Voting as friend:
          </label>
          <input
            id="voter-identity"
            type="text"
            value={voterName}
            onChange={(e) => setCustomVoterName(e.target.value)}
            placeholder="Enter your name (e.g. Priya)"
            className="border border-[#141312] bg-[#FAF7F2] px-3 py-1.5 text-sm font-semibold text-[#141312]"
          />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="text-[#5A544C] mr-1">Quick switch friend:</span>
          {["Priya", "Aarav", "Nisha", "Kabir"].map((friend) => (
            <button
              key={friend}
              type="button"
              onClick={() => setCustomVoterName(friend)}
              className={`border px-2.5 py-1 font-medium transition ${
                voterName === friend
                  ? "border-[#D94E28] bg-[#D94E28] text-white"
                  : "border-[#E5DDD0] bg-[#FAF7F2] text-[#141312] hover:border-[#141312]"
              }`}
            >
              {friend}
            </button>
          ))}
        </div>
      </section>

      {error && (
        <div className="border border-[#D94E28]/40 bg-white px-4 py-3 text-xs font-medium text-[#B93D1B]">
          {error}
        </div>
      )}

      {/* Ranked Shortlist Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-serif-display text-3xl text-[#141312]">
            Ranked Experience Shortlist ({rankedItems.length})
          </h2>
          <span className="font-mono-data text-xs text-[#5A544C]">
            LOVE (+2) · UP (+1) · VETO (−2)
          </span>
        </div>

        <div className="space-y-4">
          {rankedItems.map((item, idx) => {
            const tally = computeScore(item);
            const withinBudget = item.experience.indicativePriceInr <= plan.budgetPerPersonInr;

            return (
              <article
                key={item.id}
                className={`border bg-white p-5 transition ${
                  idx === 0 ? "border-[#C98A2C] shadow-md" : "border-[#E5DDD0]"
                }`}
              >
                <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
                  {/* Thumbnail */}
                  <Link
                    href={`/experiences/${item.experience.slug}`}
                    className="lg:col-span-3 relative aspect-[4/3] w-full overflow-hidden bg-[#1A2130] block"
                  >
                    <Image
                      src={item.experience.imageUrl}
                      alt={item.experience.title}
                      fill
                      className="object-cover"
                      sizes="(max-width: 1024px) 100vw, 280px"
                    />
                    {idx === 0 && (
                      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 bg-[#C98A2C] px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#141312]">
                        <Trophy className="h-3 w-3" />
                        #1 Leading
                      </span>
                    )}
                  </Link>

                  {/* Info & Votes */}
                  <div className="lg:col-span-6 space-y-3">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-data bg-[#FAF7F2] border border-[#E5DDD0] px-2 py-0.5 font-semibold text-[#141312]">
                        {item.timeSlotLabel}
                      </span>
                      <span className="text-[#5A544C]">
                        Added by <strong>{item.addedBy}</strong> · {item.experience.neighborhood}
                      </span>
                    </div>

                    <div>
                      <Link
                        href={`/experiences/${item.experience.slug}`}
                        className="hover:text-[#D94E28] transition"
                      >
                        <h3 className="font-serif-display text-2xl text-[#141312]">
                          {item.experience.title}
                        </h3>
                      </Link>
                      {item.notes && (
                        <p className="mt-1 text-xs italic text-[#5A544C]">
                          &ldquo;{item.notes}&rdquo;
                        </p>
                      )}
                    </div>

                    {/* Budget Comparison */}
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-mono-data font-semibold text-[#141312]">
                        Est. {formatInr(item.experience.indicativePriceInr)}/pp
                      </span>
                      <span className="font-mono-data text-[#5A544C]">
                        ({formatInr(item.experience.indicativePriceInr * plan.partySize)} for{" "}
                        {plan.partySize})
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[10px] font-semibold ${
                          withinBudget
                            ? "bg-[#E6F4EE] text-[#236B4E]"
                            : "bg-[#D94E28]/10 text-[#B93D1B]"
                        }`}
                      >
                        {withinBudget ? "Within per-person cap" : "Above per-person cap"}
                      </span>
                    </div>

                    {/* Voter Chips */}
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {item.votes.length === 0 ? (
                        <span className="text-xs text-[#5A544C]">No votes cast yet — be first!</span>
                      ) : (
                        item.votes.map((v) => (
                          <span
                            key={v.id}
                            className={`inline-flex items-center gap-1 border px-2 py-0.5 text-[11px] ${
                              v.sentiment === "LOVE"
                                ? "border-[#D94E28]/40 bg-[#D94E28]/10 text-[#B93D1B]"
                                : v.sentiment === "VETO"
                                  ? "border-[#141312]/30 bg-[#141312]/5 text-[#5A544C] line-through"
                                  : "border-[#236B4E]/30 bg-[#E6F4EE] text-[#236B4E]"
                            }`}
                          >
                            <strong>{v.voterName}</strong> · {v.sentiment}
                            {v.comment ? ` "${v.comment}"` : ""}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  {/* Interactive Vote Panel */}
                  <div className="lg:col-span-3 flex flex-col justify-between border-t border-[#E5DDD0] pt-4 lg:border-t-0 lg:border-l lg:pt-0 lg:pl-5 space-y-3">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#5A544C]">
                        Score
                      </span>
                      <span className="font-mono-data text-2xl font-bold text-[#141312]">
                        {tally.score >= 0 ? `+${tally.score}` : tally.score}
                      </span>
                    </div>

                    <div className="font-mono-data flex justify-between text-[11px] text-[#5A544C]">
                      <span>{tally.loves} Love</span>
                      <span>{tally.ups} Up</span>
                      <span>{tally.vetos} Veto</span>
                    </div>

                    <input
                      type="text"
                      value={voteComments[item.id] ?? ""}
                      onChange={(e) =>
                        setVoteComments((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                      placeholder="Optional note (e.g. In!)"
                      className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-2.5 py-1.5 text-xs text-[#141312]"
                    />

                    <div className="grid grid-cols-3 gap-1.5">
                      <button
                        type="button"
                        disabled={votingItemId === item.id}
                        onClick={() => void handleVote(item.id, "LOVE")}
                        className="flex items-center justify-center gap-1 border border-[#D94E28] bg-[#D94E28]/10 py-2 text-xs font-semibold text-[#B93D1B] transition hover:bg-[#D94E28] hover:text-white"
                        title="Love (+2)"
                      >
                        <Heart className="h-3.5 w-3.5" />
                        +2
                      </button>
                      <button
                        type="button"
                        disabled={votingItemId === item.id}
                        onClick={() => void handleVote(item.id, "UP")}
                        className="flex items-center justify-center gap-1 border border-[#236B4E] bg-[#E6F4EE] py-2 text-xs font-semibold text-[#236B4E] transition hover:bg-[#236B4E] hover:text-white"
                        title="Up (+1)"
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        +1
                      </button>
                      <button
                        type="button"
                        disabled={votingItemId === item.id}
                        onClick={() => void handleVote(item.id, "VETO")}
                        className="flex items-center justify-center gap-1 border border-[#E5DDD0] bg-[#FAF7F2] py-2 text-xs font-semibold text-[#5A544C] transition hover:border-[#141312] hover:bg-[#141312] hover:text-white"
                        title="Veto (-2)"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        -2
                      </button>
                    </div>

                    {plan.isOpenMeetup && (
                      <button
                        type="button"
                        onClick={() => {
                          setCompareQty(1);
                          setCompareExpId(item.experienceId);
                        }}
                        className="flex w-full items-center justify-center gap-1.5 bg-[#236B4E] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#19513A]"
                      >
                        <UserPlus className="h-3.5 w-3.5" />
                        Book My Solo Seat (1x · {formatInr(item.experience.indicativePriceInr)})
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setCompareQty(plan.partySize);
                        setCompareExpId(item.experienceId);
                      }}
                      className="flex w-full items-center justify-center gap-1.5 bg-[#141312] px-3 py-2 text-xs font-semibold text-white transition hover:bg-[#D94E28]"
                    >
                      <Layers className="h-3.5 w-3.5" />
                      Compare &amp; Book ({plan.partySize}x)
                    </button>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Add Another Option Picker */}
      {availableToAdd.length > 0 && (
        <section className="border border-[#E5DDD0] bg-[#F3ECE1]/60 p-5 sm:p-6">
          <h3 className="font-serif-display text-2xl text-[#141312] mb-3">
            Add Another Option from Mumbai Catalog
          </h3>
          <form
            onSubmit={(e) => void handleAddOption(e)}
            className="grid grid-cols-1 gap-3 sm:grid-cols-12"
          >
            <div className="sm:col-span-6">
              <select
                value={addExperienceId || availableToAdd[0]?.id || ""}
                onChange={(e) => setAddExperienceId(e.target.value)}
                className="w-full border border-[#E5DDD0] bg-white px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Choose Mumbai experience to add"
              >
                {availableToAdd.map((exp) => (
                  <option key={exp.id} value={exp.id}>
                    {exp.title} — {exp.neighborhood} ({formatInr(exp.indicativePriceInr)}/pp)
                  </option>
                ))}
              </select>
            </div>
            <div className="sm:col-span-3">
              <input
                type="text"
                value={addSlotLabel}
                onChange={(e) => setAddSlotLabel(e.target.value)}
                placeholder="e.g. Sat • 8:00 PM"
                className="w-full border border-[#E5DDD0] bg-white px-3 py-2.5 text-sm text-[#141312]"
                aria-label="Time slot label"
              />
            </div>
            <div className="sm:col-span-3">
              <button
                type="submit"
                disabled={addingOption}
                className="flex w-full items-center justify-center gap-1.5 bg-[#D94E28] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
              >
                {addingOption ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Plus className="h-4 w-4" />
                )}
                Add to Shortlist
              </button>
            </div>
          </form>
        </section>
      )}

      <SupplierCompareDrawer
        experienceId={compareExpId}
        partySize={compareQty ?? (plan.isOpenMeetup ? 1 : plan.partySize)}
        onClose={() => {
          setCompareExpId(null);
          setCompareQty(null);
        }}
        onJumpExperience={(nextId) => setCompareExpId(nextId)}
        onSelectOffer={(offer, experience) => {
          const chosenQty = compareQty ?? (plan.isOpenMeetup ? 1 : plan.partySize);
          setCompareExpId(null);
          setCompareQty(null);
          setCheckoutState({
            offer,
            experience,
            quantity: chosenQty,
          });
        }}
      />

      <BookingCheckoutModal
        offer={checkoutState?.offer ?? null}
        experience={checkoutState?.experience ?? null}
        defaultQuantity={checkoutState?.quantity ?? (plan.isOpenMeetup ? 1 : plan.partySize)}
        onClose={() => setCheckoutState(null)}
        onConfirmed={() => {
          void handleStatusChange("BOOKED");
        }}
      />
    </div>
  );
}
