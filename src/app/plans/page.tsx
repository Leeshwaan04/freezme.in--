"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import Image from "next/image";
import { useRouter } from "next/navigation";
import {
  Users,
  Plus,
  Vote,
  Calendar,
  ArrowRight,
  X,
  Loader2,
  Check,
  Sparkles,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import {
  formatInr,
  type DiscoveredExperience,
  type GroupPlanData,
} from "@/lib/client-types";

export default function GroupPlansPage() {
  const router = useRouter();
  const { user } = useAuth();
  const [plans, setPlans] = useState<GroupPlanData[]>([]);
  const [filterMode, setFilterMode] = useState<"ALL" | "OPEN" | "PRIVATE">("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Create modal state
  const [createOpen, setCreateOpen] = useState(false);
  const [catalog, setCatalog] = useState<DiscoveredExperience[]>([]);
  const [title, setTitle] = useState("Friday Night Bandra Crew");
  const [targetDateLabel, setTargetDateLabel] = useState("This Friday • 7:30 PM");
  const [partySize, setPartySize] = useState(6);
  const [budgetPerPersonInr, setBudgetPerPersonInr] = useState(1800);
  const [creatorName, setCreatorName] = useState("Aarav");
  const [isOpenMeetup, setIsOpenMeetup] = useState(true);
  const [meetupVibe, setMeetupVibe] = useState("Solo-Friendly · Meet New Mumbai Explorers");
  const [neighborhood, setNeighborhood] = useState("Bandra West");
  const [selectedExpIds, setSelectedExpIds] = useState<string[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    async function load() {
      try {
        const res = await fetch("/api/plans", { cache: "no-store" });
        const data = (await res.json()) as { plans?: GroupPlanData[]; error?: string };
        if (!active) return;
        if (!res.ok) {
          setError(data.error || "Failed to load group plans.");
          return;
        }
        setPlans(data.plans ?? []);
      } catch {
        if (active) setError("Network error loading group plans.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, []);

  async function openCreateModal() {
    setCreateOpen(true);
    setCreateError(null);
    if (user?.name) {
      setCreatorName(user.name.split(" ")[0]);
    }
    if (catalog.length === 0) {
      try {
        const res = await fetch("/api/discover?radiusKm=25", { cache: "no-store" });
        const data = (await res.json()) as { items?: DiscoveredExperience[] };
        const items = data.items ?? [];
        setCatalog(items);
        if (items.length >= 3 && selectedExpIds.length === 0) {
          setSelectedExpIds(items.slice(0, 3).map((i) => i.id));
        }
      } catch {
        // Fallback: server selects featured defaults if empty
      }
    }
  }

  function toggleExperience(id: string) {
    setSelectedExpIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  }

  async function handleCreatePlan(e: FormEvent) {
    e.preventDefault();
    setCreateError(null);
    setSubmitting(true);
    try {
      const res = await fetch("/api/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title,
          targetDateLabel,
          partySize,
          budgetPerPersonInr,
          creatorName: creatorName.trim() || "Mumbai Host",
          isOpenMeetup,
          meetupVibe: isOpenMeetup ? meetupVibe.trim() : undefined,
          neighborhood,
          experienceIds: selectedExpIds.length > 0 ? selectedExpIds : undefined,
        }),
      });
      const data = (await res.json()) as { plan?: GroupPlanData; error?: string };
      if (!res.ok || !data.plan) {
        setCreateError(data.error || "Could not create group plan.");
        return;
      }
      router.push(`/plans/${data.plan.slug}`);
    } catch {
      setCreateError("Network error creating group plan.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2 max-w-2xl">
          <span className="font-mono-data inline-block border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            Social Group Consensus · Zero WhatsApp Chaos
          </span>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#141312]">
            Mumbai Group Plans &amp; Voting Rooms
          </h1>
          <p className="text-sm leading-relaxed text-[#5A544C]">
            Shortlist experiences, split budgets transparently per person, collect instant{" "}
            <span className="font-mono-data text-[#141312]">LOVE / UP / VETO</span> votes from your
            crew, and lock the winning slot in one checkout.
          </p>
        </div>

        <button
          type="button"
          onClick={() => void openCreateModal()}
          className="inline-flex items-center justify-center gap-2 bg-[#D94E28] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#B93D1B]"
        >
          <Plus className="h-4 w-4" />
          Create New Group Plan
        </button>
      </div>

      {error && (
        <div className="border border-[#D94E28]/40 bg-white p-4 text-sm text-[#B93D1B]">
          {error}
        </div>
      )}

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: "ALL" as const, label: `All Plans (${plans.length})` },
          {
            id: "OPEN" as const,
            label: `Open Social Tables (${plans.filter((p) => p.isOpenMeetup).length})`,
          },
          {
            id: "PRIVATE" as const,
            label: `Private Friend Votes (${plans.filter((p) => !p.isOpenMeetup).length})`,
          },
        ].map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setFilterMode(t.id)}
            className={`border px-3.5 py-2 text-xs font-semibold transition ${
              filterMode === t.id
                ? "border-[#141312] bg-[#141312] text-white"
                : "border-[#E5DDD0] bg-white text-[#5A544C] hover:border-[#141312]"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Plans List */}
      {loading ? (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {[1, 2].map((n) => (
            <div key={n} className="h-64 animate-pulse border border-[#E5DDD0] bg-white" />
          ))}
        </div>
      ) : plans.length === 0 ? (
        <div className="border border-[#E5DDD0] bg-white p-12 text-center space-y-4">
          <p className="font-serif-display text-3xl text-[#141312]">No active group plans yet.</p>
          <p className="text-sm text-[#5A544C]">
            Create a shareable Mumbai voting room or convert an AI Concierge plan from Discover.
          </p>
          <button
            type="button"
            onClick={() => void openCreateModal()}
            className="bg-[#141312] px-5 py-2.5 text-xs font-semibold text-white"
          >
            Start Your First Group Plan
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {plans
            .filter((p) =>
              filterMode === "OPEN" ? Boolean(p.isOpenMeetup) : filterMode === "PRIVATE" ? !p.isOpenMeetup : true
            )
            .map((plan) => {
            const totalVotes = plan.items.reduce((sum, item) => sum + item.votes.length, 0);
            const filledSeats = (plan.participants ?? []).reduce((s, p) => s + p.seatsReserved, 0);
            const statusStyle =
              plan.status === "LOCKED"
                ? "bg-[#E6F4EE] text-[#236B4E] border-[#236B4E]/30"
                : plan.status === "BOOKED"
                  ? "bg-[#1A2130] text-white border-[#1A2130]"
                  : "bg-[#C98A2C]/15 text-[#916014] border-[#C98A2C]/40";

            return (
              <article
                key={plan.id}
                className="flex flex-col justify-between border border-[#E5DDD0] bg-white p-5 sm:p-6 transition hover:border-[#141312]/50 hover:shadow-md"
              >
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {plan.isOpenMeetup && (
                        <span className="font-mono-data bg-[#D94E28] px-2 py-0.5 text-[10px] font-bold uppercase text-white">
                          Open Social Table · {filledSeats}/{plan.partySize}
                        </span>
                      )}
                      <span className="font-mono-data text-[11px] text-[#5A544C]">
                        /{plan.slug}
                      </span>
                    </div>
                    <span
                      className={`font-mono-data border px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${statusStyle}`}
                    >
                      {plan.status}
                    </span>
                  </div>

                  <div>
                    <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312]">
                      {plan.title}
                    </h2>
                    <p className="mt-1 flex flex-wrap items-center gap-3 text-xs text-[#5A544C]">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="h-3.5 w-3.5 text-[#D94E28]" />
                        {plan.targetDateLabel}
                      </span>
                      <span className="inline-flex items-center gap-1 font-mono-data">
                        <Users className="h-3.5 w-3.5 text-[#141312]" />
                        {plan.partySize} guests
                      </span>
                      <span className="font-mono-data font-semibold text-[#141312]">
                        {formatInr(plan.budgetPerPersonInr)}/pp cap
                      </span>
                    </p>
                  </div>

                  {/* Shortlist Thumbnails */}
                  <div className="grid grid-cols-3 gap-2">
                    {plan.items.slice(0, 3).map((item) => (
                      <div key={item.id} className="border border-[#E5DDD0] bg-[#FAF7F2]">
                        <div className="relative h-20 w-full bg-[#1A2130]">
                          <Image
                            src={item.experience.imageUrl}
                            alt={item.experience.title}
                            fill
                            className="object-cover"
                            sizes="180px"
                          />
                        </div>
                        <p className="truncate px-2 py-1.5 text-[11px] font-semibold text-[#141312]">
                          {item.experience.title}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap items-center justify-between gap-3 border-t border-[#E5DDD0] pt-4">
                  <div className="flex items-center gap-3 text-xs text-[#5A544C]">
                    <span>Host: <strong className="text-[#141312]">{plan.creatorName}</strong></span>
                    <span className="inline-flex items-center gap-1 font-mono-data">
                      <Vote className="h-3.5 w-3.5 text-[#D94E28]" />
                      {plan.items.length} options · {totalVotes} votes
                    </span>
                  </div>

                  <Link
                    href={`/plans/${plan.slug}`}
                    className="inline-flex items-center gap-1.5 bg-[#141312] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#D94E28]"
                  >
                    {plan.isOpenMeetup ? "Claim Seat & Vote" : "Open Voting Room"}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Create New Group Plan Modal */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#141312]/60 p-4 backdrop-blur-[2px]"
          role="dialog"
          aria-modal="true"
          aria-label="Create New Group Plan"
        >
          <div className="w-full max-w-2xl max-h-[90vh] overflow-y-auto border border-[#E5DDD0] bg-[#FAF7F2] shadow-2xl animate-editorial-enter">
            <div className="sticky top-0 z-10 flex items-center justify-between border-b border-[#E5DDD0] bg-white px-6 py-4">
              <div>
                <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
                  New Social Plan Room
                </p>
                <h2 className="font-serif-display text-2xl text-[#141312]">
                  Build a Shareable Shortlist
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setCreateOpen(false)}
                className="border border-[#E5DDD0] p-2 text-[#5A544C] hover:text-[#141312]"
                aria-label="Close create plan dialog"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={(e) => void handleCreatePlan(e)} className="p-6 space-y-5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Plan Title
                  </label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Target Date &amp; Time
                  </label>
                  <input
                    type="text"
                    required
                    value={targetDateLabel}
                    onChange={(e) => setTargetDateLabel(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Host Name
                  </label>
                  <input
                    type="text"
                    required
                    value={creatorName}
                    onChange={(e) => setCreatorName(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Party Size (Friends)
                  </label>
                  <input
                    type="number"
                    min={2}
                    max={20}
                    value={partySize}
                    onChange={(e) => setPartySize(Number(e.target.value))}
                    className="font-mono-data w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Budget Per Person (₹)
                  </label>
                  <input
                    type="number"
                    min={300}
                    max={50000}
                    step={100}
                    value={budgetPerPersonInr}
                    onChange={(e) => setBudgetPerPersonInr(Number(e.target.value))}
                    className="font-mono-data w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312]"
                  />
                </div>
              </div>

              {/* Open Table Toggle */}
              <div className="border border-[#E5DDD0] bg-white p-3.5 space-y-3">
                <label className="flex items-start gap-2.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOpenMeetup}
                    onChange={(e) => setIsOpenMeetup(e.target.checked)}
                    className="mt-0.5 accent-[#D94E28]"
                  />
                  <div>
                    <span className="block text-xs font-bold text-[#141312]">
                      Open Social Table (Solo-Friendly Mumbai Meetup)
                    </span>
                    <span className="block text-[11px] text-[#5A544C]">
                      Let solo explorers in Mumbai discover and claim remaining seats instead of staying home.
                    </span>
                  </div>
                </label>

                {isOpenMeetup && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                    <input
                      type="text"
                      value={meetupVibe}
                      onChange={(e) => setMeetupVibe(e.target.value)}
                      placeholder="Vibe tag (e.g. Board Games & Coffee)"
                      className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                    <input
                      type="text"
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      placeholder="Neighborhood (e.g. Bandra West)"
                      className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                  </div>
                )}
              </div>

              {/* Pick Initial Experiences */}
              <div className="space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold uppercase tracking-wider text-[#141312]">
                    Select Initial Mumbai Shortlist ({selectedExpIds.length} picked)
                  </span>
                  <span className="font-mono-data text-[11px] text-[#5A544C]">
                    Pick 2–5 options
                  </span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-60 overflow-y-auto border border-[#E5DDD0] bg-white p-2.5">
                  {catalog.map((exp) => {
                    const checked = selectedExpIds.includes(exp.id);
                    return (
                      <button
                        key={exp.id}
                        type="button"
                        onClick={() => toggleExperience(exp.id)}
                        className={`flex items-center justify-between gap-2 border p-2.5 text-left text-xs transition ${
                          checked
                            ? "border-[#D94E28] bg-[#FAF7F2]"
                            : "border-[#E5DDD0] bg-white hover:border-[#141312]/40"
                        }`}
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#141312] truncate">{exp.title}</p>
                          <p className="font-mono-data text-[11px] text-[#5A544C]">
                            {exp.neighborhood} · {formatInr(exp.indicativePriceInr)}/pp
                          </p>
                        </div>
                        <span
                          className={`flex h-5 w-5 shrink-0 items-center justify-center border ${
                            checked
                              ? "border-[#D94E28] bg-[#D94E28] text-white"
                              : "border-[#E5DDD0]"
                          }`}
                        >
                          {checked && <Check className="h-3 w-3" />}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {createError && (
                <p className="border border-[#D94E28]/40 bg-[#D94E28]/10 px-3 py-2 text-xs text-[#B93D1B]">
                  {createError}
                </p>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                Launch Shareable Voting Room
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
