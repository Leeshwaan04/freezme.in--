"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  CalendarPlus,
  Check,
  CheckCircle2,
  Code2,
  IndianRupee,
  Loader2,
  PlusCircle,
  Store,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { formatInr, type BusinessInventoryResponse } from "@/lib/client-types";
import { moodTagLabel } from "@/lib/mood-labels";

const CATEGORIES = ["DINING", "EVENTS", "MOVIES", "SPORTS", "ACTIVITIES", "STAYS"] as const;
const NEIGHBORHOODS = [
  "Bandra West",
  "Lower Parel",
  "Colaba",
  "Kala Ghoda",
  "Juhu",
  "Andheri West",
  "Powai",
  "Worli",
];
const MOODS = ["date-night", "fun-with-friends", "relax-unwind", "adventure"];

export default function BusinessPortalPage() {
  const { user, openAuthModal } = useAuth();
  const [data, setData] = useState<BusinessInventoryResponse | null>(null);

  // Tab between NEW_EXPERIENCE and ADD_SLOT
  const [formMode, setFormMode] = useState<"NEW_EXPERIENCE" | "ADD_SLOT">("NEW_EXPERIENCE");
  const [submitting, setSubmitting] = useState(false);
  const [copiedBadgeSlug, setCopiedBadgeSlug] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // New Experience fields
  const [title, setTitle] = useState("");
  const [subtitle, setSubtitle] = useState("");
  const [description, setDescription] = useState("");
  const [category, setCategory] = useState<(typeof CATEGORIES)[number]>("DINING");
  const [subcategory, setSubcategory] = useState("");
  const [neighborhood, setNeighborhood] = useState("Bandra West");
  const [moodTags, setMoodTags] = useState<string[]>(["date-night", "relax-unwind"]);
  const [indicativePriceInr, setIndicativePriceInr] = useState(500);
  const [newSlotLabel, setNewSlotLabel] = useState("");
  const [newStartsAt, setNewStartsAt] = useState("");
  const [newUnits, setNewUnits] = useState(10);
  const [newSeatSummary, setNewSeatSummary] = useState("");

  // Add Slot fields
  const [selectedExpId, setSelectedExpId] = useState("");
  const [addSlotLabel, setAddSlotLabel] = useState("");
  const [addStartsAt, setAddStartsAt] = useState("");
  const [addBasePrice, setAddBasePrice] = useState(500);
  const [addUnits, setAddUnits] = useState(10);
  const [addOfferLabel, setAddOfferLabel] = useState("");
  const [addSeatSummary, setAddSeatSummary] = useState("");

  // Public B2B Venue Lead Inquiry Form
  const [leadVenueName, setLeadVenueName] = useState("");
  const [leadCategory, setLeadCategory] = useState<(typeof CATEGORIES)[number]>("DINING");
  const [leadNeighborhood, setLeadNeighborhood] = useState("Bandra West");
  const [leadContactName, setLeadContactName] = useState("");
  const [leadEmail, setLeadEmail] = useState("");
  const [leadPhone, setLeadPhone] = useState("");
  const [leadLink, setLeadLink] = useState("");
  const [leadNotes, setLeadNotes] = useState("");
  const [leadSubmitting, setLeadSubmitting] = useState(false);
  const [leadStatus, setLeadStatus] = useState<{ ok: boolean; text: string } | null>(null);

  const loadInventory = useCallback(async () => {
    const res = await fetch("/api/business/inventory", { cache: "no-store" });
    if (!res.ok) {
      setData(null);
      return;
    }
    const json = (await res.json()) as BusinessInventoryResponse;
    setData(json);
    if (json.experiences.length > 0 && !selectedExpId) {
      setSelectedExpId(json.experiences[0].id);
    }
  }, [selectedExpId]);

  const canManage = user?.role === "PARTNER" || user?.role === "ADMIN";
  const activeData = canManage ? data : null;
  const loading = canManage && activeData === null;

  useEffect(() => {
    if (!canManage) return;
    const controller = new AbortController();
    async function syncInventory() {
      try {
        const res = await fetch("/api/business/inventory", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setData(null);
          return;
        }
        const json = (await res.json()) as BusinessInventoryResponse;
        if (controller.signal.aborted) return;
        setData(json);
        if (json.experiences.length > 0) {
          setSelectedExpId((prev) => prev || json.experiences[0].id);
        }
      } catch {
        // Ignore aborted background requests on rapid navigation
      }
    }
    void syncInventory();
    return () => {
      controller.abort();
    };
  }, [canManage, user?.id]);

  function toggleMood(m: string) {
    setMoodTags((prev) =>
      prev.includes(m) ? (prev.length === 1 ? prev : prev.filter((x) => x !== m)) : [...prev, m]
    );
  }

  function toIso(localValue: string): string {
    const d = new Date(localValue);
    return Number.isNaN(d.getTime()) ? "" : d.toISOString();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    const chosen = formMode === "NEW_EXPERIENCE" ? newStartsAt : addStartsAt;
    if (!chosen) {
      setFeedback({ ok: false, text: "Choose the date and time this slot takes place." });
      return;
    }
    setSubmitting(true);
    setFeedback(null);
    try {
      const payload =
        formMode === "NEW_EXPERIENCE"
          ? {
              mode: "NEW_EXPERIENCE",
              title,
              subtitle,
              description,
              category,
              subcategory,
              neighborhood,
              moodTags,
              indicativePriceInr,
              slotLabel: newSlotLabel,
              startsAt: toIso(newStartsAt),
              availableUnits: newUnits,
              seatSummary: newSeatSummary || undefined,
            }
          : {
              mode: "ADD_SLOT",
              experienceId: selectedExpId || data?.experiences[0]?.id,
              slotLabel: addSlotLabel,
              startsAt: toIso(addStartsAt),
              basePriceInr: addBasePrice,
              availableUnits: addUnits,
              offerLabel: addOfferLabel || undefined,
              seatSummary: addSeatSummary || undefined,
            };

      const res = await fetch("/api/business/inventory", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const json = (await res.json()) as {
        experience?: { freezmeId: string; title: string };
        slot?: { slotLabel: string };
        error?: string;
      };

      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "Failed to publish inventory." });
        return;
      }

      setFeedback({
        ok: true,
        text:
          formMode === "NEW_EXPERIENCE"
            ? `Published ${json.experience?.freezmeId ?? ""} "${json.experience?.title ?? title}" live to Mumbai Discover!`
            : `Added live slot "${json.slot?.slotLabel ?? addSlotLabel}" cleanly.`,
      });
      await loadInventory();
    } catch {
      setFeedback({ ok: false, text: "Network error publishing merchant inventory." });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleSubmitVenueLead(e: FormEvent) {
    e.preventDefault();
    setLeadSubmitting(true);
    setLeadStatus(null);
    try {
      const res = await fetch("/api/business/leads", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          venueName: leadVenueName,
          category: leadCategory,
          neighborhood: leadNeighborhood,
          contactName: leadContactName,
          email: leadEmail,
          phone: leadPhone || undefined,
          websiteOrIg: leadLink || undefined,
          notes: leadNotes || undefined,
        }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setLeadStatus({ ok: false, text: json.error || "Could not submit application." });
        return;
      }
      setLeadStatus({
        ok: true,
        text: json.message || "Venue application received! Confirmation emailed.",
      });
      setLeadVenueName("");
      setLeadContactName("");
      setLeadEmail("");
      setLeadPhone("");
      setLeadLink("");
      setLeadNotes("");
    } catch {
      setLeadStatus({ ok: false, text: "Network error submitting venue inquiry." });
    } finally {
      setLeadSubmitting(false);
    }
  }

  const stats = data?.stats;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <span className="font-mono-data inline-block border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            Freezme for venues
          </span>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#141312]">
            Merchant Partner Portal
          </h1>
          <p className="text-sm text-[#5A544C]">
            Publish Mumbai catalog listings, manage your live slots, and track net
            settlements ({data?.partner ? `${data.partner.commissionBps / 100}% platform fee` : "T+2 payout"}).
          </p>
        </div>

        {!canManage && (
          <button
            type="button"
            onClick={openAuthModal}
            className="inline-flex items-center gap-2 bg-[#1A2130] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#D94E28]"
          >
            <Store className="h-4 w-4 text-[#C98A2C]" />
            {user ? "Switch account" : "Venue partner sign in"}
          </button>
        )}
      </div>

      {/* Public B2B Venue Onboarding + Partner Auth Gate */}
      {!canManage ? (
        <div className="space-y-8">
          <div className="grid grid-cols-1 gap-8 border border-[#E5DDD0] bg-white p-6 sm:p-8 lg:grid-cols-12">
            <div className="lg:col-span-5 space-y-4">
              <span className="font-mono-data inline-block bg-[#E6F4EE] px-2.5 py-1 text-[11px] font-bold uppercase tracking-wider text-[#236B4E]">
                Free Venue Onboarding · T+2 Settlement
              </span>
              <h2 className="font-serif-display text-3xl text-[#141312]">
                List Your Mumbai Venue or Experience on Freezme
              </h2>
              <p className="text-sm leading-relaxed text-[#5A544C]">
                Join Stage-1 Direct Supply across Bandra, Lower Parel, Colaba, and Juhu. Get
                intent-matched group bookings, Open Social Table demand, and SEO
                discovery with zero upfront cost.
              </p>
              <ul className="space-y-2 text-xs text-[#141312]">
                <li>• Your own venue page on Freezme, and a place in suggested evening plans</li>
                <li>• ₹0 convenience fee positioning vs ticketing aggregators</li>
                <li>• Shareable Partner Backlink Badge &amp; instant payout tracking</li>
              </ul>
            </div>

            <form
              onSubmit={(e) => void handleSubmitVenueLead(e)}
              className="lg:col-span-7 border border-[#E5DDD0] bg-[#FAF7F2] p-5 space-y-3"
            >
              <p className="text-xs font-bold uppercase tracking-wider text-[#141312]">
                Partner With Freezme (Get Onboarded in 24 Hours)
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  required
                  minLength={2}
                  value={leadVenueName}
                  onChange={(e) => setLeadVenueName(e.target.value)}
                  placeholder="Venue / Studio / Organizer Name"
                  className="border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                />
                <input
                  type="text"
                  required
                  minLength={2}
                  value={leadContactName}
                  onChange={(e) => setLeadContactName(e.target.value)}
                  placeholder="Your Name & Role"
                  className="border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                />
                <select
                  value={leadCategory}
                  onChange={(e) => setLeadCategory(e.target.value as (typeof CATEGORIES)[number])}
                  aria-label="Venue category"
                  className="border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
                <select
                  value={leadNeighborhood}
                  onChange={(e) => setLeadNeighborhood(e.target.value)}
                  aria-label="Venue neighborhood"
                  className="border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                >
                  {NEIGHBORHOODS.map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
                <input
                  type="email"
                  required
                  value={leadEmail}
                  onChange={(e) => setLeadEmail(e.target.value)}
                  placeholder="Business email"
                  className="border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                />
                <input
                  type="tel"
                  value={leadPhone}
                  onChange={(e) => setLeadPhone(e.target.value)}
                  placeholder="Phone / WhatsApp (Optional)"
                  className="border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
                />
              </div>
              <input
                type="text"
                value={leadLink}
                onChange={(e) => setLeadLink(e.target.value)}
                placeholder="Website, Instagram @handle, or booking URL (Optional)"
                className="w-full border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
              />
              <textarea
                rows={2}
                value={leadNotes}
                onChange={(e) => setLeadNotes(e.target.value)}
                placeholder="Pricing range, weekly schedule, or Open Social Table interest (Optional)"
                className="w-full border border-[#E5DDD0] bg-white px-3 py-2 text-xs text-[#141312]"
              />
              {leadStatus && (
                <p
                  className={`px-3 py-2 text-xs font-medium ${
                    leadStatus.ok
                      ? "bg-[#E6F4EE] text-[#236B4E]"
                      : "bg-[#D94E28]/10 text-[#B93D1B]"
                  }`}
                >
                  {leadStatus.text}
                </p>
              )}
              <button
                type="submit"
                disabled={leadSubmitting}
                className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
              >
                {leadSubmitting ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <PlusCircle className="h-3.5 w-3.5" />
                )}
                Submit Venue Partnership Inquiry
              </button>
            </form>
          </div>

          <div className="border border-[#C98A2C] bg-[#FFFDF8] p-8 text-center space-y-4">
            <Store className="mx-auto h-10 w-10 text-[#C98A2C]" />
            <div className="space-y-1.5 max-w-lg mx-auto">
              <h2 className="font-serif-display text-3xl text-[#141312]">
                Partner or Admin Authentication Required
              </h2>
              <p className="text-xs leading-relaxed text-[#5A544C]">
                Already an onboarded venue partner? Sign in with your registered email to manage live
                slots and settlements.
              </p>
            </div>
            <button
              type="button"
              onClick={openAuthModal}
              className="inline-flex items-center gap-2 bg-[#141312] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E28]"
            >
              <Store className="h-3.5 w-3.5 text-[#C98A2C]" />
              {user ? "Switch account" : "Partner sign in"}
            </button>
          </div>
        </div>
      ) : (
        <>

      {/* 6-Card KPI Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        {[
          { label: "Active Listings", value: stats ? String(stats.listingCount) : "—" },
          { label: "Live Slots", value: stats ? String(stats.activeSlots) : "—" },
          { label: "Confirmed Orders", value: stats ? String(stats.confirmedCount) : "—" },
          { label: "Gross Sales", value: stats ? formatInr(stats.grossSalesInr) : "—" },
          { label: "Platform Commission", value: stats ? formatInr(stats.totalCommissionInr) : "—" },
          { label: "Net Merchant Payout", value: stats ? formatInr(stats.netPayoutInr) : "—", accent: true },
        ].map((kpi) => (
          <div
            key={kpi.label}
            className={`border p-4 ${
              kpi.accent
                ? "border-[#236B4E]/40 bg-[#E6F4EE]"
                : "border-[#E5DDD0] bg-white"
            }`}
          >
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5A544C]">
              {kpi.label}
            </p>
            <p
              className={`font-mono-data mt-1.5 text-xl sm:text-2xl font-bold ${
                kpi.accent ? "text-[#236B4E]" : "text-[#141312]"
              }`}
            >
              {kpi.value}
            </p>
          </div>
        ))}
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Publish / Add Slot Forms */}
        <section className="lg:col-span-5 border border-[#E5DDD0] bg-white p-6 space-y-5">
          <div className="flex border-b border-[#E5DDD0]">
            <button
              type="button"
              onClick={() => {
                setFormMode("NEW_EXPERIENCE");
                setFeedback(null);
              }}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                formMode === "NEW_EXPERIENCE"
                  ? "border-[#D94E28] text-[#141312]"
                  : "border-transparent text-[#5A544C]"
              }`}
            >
              <PlusCircle className="h-3.5 w-3.5" />
              New Experience
            </button>
            <button
              type="button"
              onClick={() => {
                setFormMode("ADD_SLOT");
                setFeedback(null);
              }}
              className={`flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-xs font-bold uppercase tracking-wider transition ${
                formMode === "ADD_SLOT"
                  ? "border-[#D94E28] text-[#141312]"
                  : "border-transparent text-[#5A544C]"
              }`}
            >
              <CalendarPlus className="h-3.5 w-3.5" />
              Add Live Slot
            </button>
          </div>

          <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4">
            {formMode === "NEW_EXPERIENCE" ? (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">Title</label>
                  <input
                    type="text"
                    required
                    minLength={3}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Subtitle
                  </label>
                  <input
                    type="text"
                    required
                    minLength={5}
                    value={subtitle}
                    onChange={(e) => setSubtitle(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Description
                  </label>
                  <textarea
                    rows={2}
                    required
                    minLength={10}
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Category
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as (typeof CATEGORIES)[number])}
                      className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {c}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Subcategory
                    </label>
                    <input
                      type="text"
                      required
                      value={subcategory}
                      onChange={(e) => setSubcategory(e.target.value)}
                      className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Mumbai Hub
                    </label>
                    <select
                      value={neighborhood}
                      onChange={(e) => setNeighborhood(e.target.value)}
                      className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    >
                      {NEIGHBORHOODS.map((n) => (
                        <option key={n} value={n}>
                          {n}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Price / Person (₹)
                    </label>
                    <input
                      type="number"
                      min={150}
                      max={50000}
                      value={indicativePriceInr}
                      onChange={(e) => setIndicativePriceInr(Number(e.target.value))}
                      className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold text-[#5A544C] mb-1.5">
                    Mood Tags
                  </span>
                  <div className="flex flex-wrap gap-1.5">
                    {MOODS.map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => toggleMood(m)}
                        className={`border px-2.5 py-1 text-[11px] font-semibold ${
                          moodTags.includes(m)
                            ? "border-[#D94E28] bg-[#D94E28] text-white"
                            : "border-[#E5DDD0] bg-[#FAF7F2] text-[#5A544C]"
                        }`}
                      >
                        {moodTagLabel(m)}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3 border-t border-[#E5DDD0] pt-3">
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Initial Live Slot Label
                    </label>
                    <input
                      type="text"
                      required
                      value={newSlotLabel}
                      onChange={(e) => setNewSlotLabel(e.target.value)}
                      placeholder="e.g. Sat • 7:30 PM Veranda Set"
                      className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                  </div>
                  <div className="col-span-2">
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Slot starts (date &amp; time, IST)
                    </label>
                    <input
                      type="datetime-local"
                      required
                      value={newStartsAt}
                      onChange={(e) => setNewStartsAt(e.target.value)}
                      className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Available Units
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={newUnits}
                      onChange={(e) => setNewUnits(Number(e.target.value))}
                      className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Seat Summary
                    </label>
                    <input
                      type="text"
                      value={newSeatSummary}
                      onChange={(e) => setNewSeatSummary(e.target.value)}
                      className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
                    />
                  </div>
                </div>
              </>
            ) : (
              <>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Existing Direct Experience
                  </label>
                  <select
                    value={selectedExpId || data?.experiences[0]?.id || ""}
                    onChange={(e) => setSelectedExpId(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2.5 text-sm text-[#141312]"
                  >
                    {(data?.experiences ?? []).map((exp) => (
                      <option key={exp.id} value={exp.id}>
                        {exp.freezmeId} — {exp.title}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Slot Label
                  </label>
                  <input
                    type="text"
                    required
                    value={addSlotLabel}
                    onChange={(e) => setAddSlotLabel(e.target.value)}
                    placeholder="e.g. Sun • 6:30 PM Golden Hour"
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Slot starts (date &amp; time, IST)
                  </label>
                  <input
                    type="datetime-local"
                    required
                    value={addStartsAt}
                    onChange={(e) => setAddStartsAt(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Base Price (₹)
                    </label>
                    <input
                      type="number"
                      min={100}
                      max={50000}
                      value={addBasePrice}
                      onChange={(e) => setAddBasePrice(Number(e.target.value))}
                      className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Available Units
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={200}
                      value={addUnits}
                      onChange={(e) => setAddUnits(Number(e.target.value))}
                      className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Offer Label
                  </label>
                  <input
                    type="text"
                    value={addOfferLabel}
                    onChange={(e) => setAddOfferLabel(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                    Seat / Deck Summary
                  </label>
                  <input
                    type="text"
                    value={addSeatSummary}
                    onChange={(e) => setAddSeatSummary(e.target.value)}
                    className="w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                  />
                </div>
              </>
            )}

            {feedback && (
              <div
                className={`flex items-start gap-2 px-3 py-2.5 text-xs font-medium ${
                  feedback.ok
                    ? "bg-[#E6F4EE] text-[#236B4E]"
                    : "bg-[#D94E28]/10 text-[#B93D1B]"
                }`}
              >
                <CheckCircle2 className="h-4 w-4 shrink-0" />
                <span>{feedback.text}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
            >
              {submitting ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <PlusCircle className="h-4 w-4" />
              )}
              {formMode === "NEW_EXPERIENCE"
                ? "Publish Experience & Live Slot"
                : "Add Direct Live Slot"}
            </button>
          </form>
        </section>

        {/* Live Catalog & Direct Slots + Recent Merchant Orders */}
        <section className="lg:col-span-7 space-y-6">
          <div className="border border-[#E5DDD0] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5DDD0] pb-3">
              <h2 className="font-serif-display text-2xl text-[#141312]">
                Your bookable experiences ({data?.experiences.length ?? 0})
              </h2>
              <span className="font-mono-data text-xs text-[#5A544C]">No booking fee for guests</span>
            </div>

            {loading ? (
              <div className="h-40 animate-pulse bg-[#E5DDD0]/40" />
            ) : (
              <div className="space-y-4 max-h-[460px] overflow-y-auto pr-1">
                {(data?.experiences ?? []).map((exp) => (
                  <div key={exp.id} className="border border-[#E5DDD0] bg-[#FAF7F2]/60 p-4 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="font-mono-data text-[11px] font-bold text-[#D94E28]">
                          {exp.freezmeId} · {exp.neighborhood}
                        </span>
                        <h3 className="font-serif-display text-xl text-[#141312]">{exp.title}</h3>
                      </div>
                      <span className="font-mono-data text-sm font-semibold text-[#141312]">
                        {formatInr(exp.indicativePriceInr)}/pp
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <a
                        href={`/experiences/${exp.slug}`}
                        className="font-medium text-[#D94E28] hover:underline"
                      >
                        /experiences/{exp.slug}
                      </a>
                      <button
                        type="button"
                        onClick={() => {
                          const snippet = `<a href="https://freezme.in/experiences/${exp.slug}" target="_blank" rel="noopener">Book ${exp.title} on Freezme Mumbai</a>`;
                          void navigator.clipboard?.writeText(snippet).then(() => {
                            setCopiedBadgeSlug(exp.slug);
                            setTimeout(() => setCopiedBadgeSlug(null), 2000);
                          });
                        }}
                        className="inline-flex items-center gap-1 border border-[#E5DDD0] bg-white px-2.5 py-1 font-medium text-[#141312] hover:border-[#141312]"
                      >
                        {copiedBadgeSlug === exp.slug ? (
                          <>
                            <Check className="h-3 w-3 text-[#236B4E]" />
                            Copied Badge HTML!
                          </>
                        ) : (
                          <>
                            <Code2 className="h-3 w-3 text-[#D94E28]" />
                            Copy Partner Backlink Badge
                          </>
                        )}
                      </button>
                    </div>

                    <div className="space-y-1.5">
                      {exp.liveSlots.map((slot) => (
                        <div
                          key={slot.id}
                          className="flex flex-wrap items-center justify-between gap-2 border border-[#E5DDD0] bg-white px-3 py-2 text-xs"
                        >
                          <div>
                            <span className="font-mono-data font-semibold text-[#141312]">
                              {slot.slotLabel}
                            </span>
                            {slot.seatSummary && (
                              <span className="ml-2 text-[#5A544C]">· {slot.seatSummary}</span>
                            )}
                          </div>
                          <div className="font-mono-data flex items-center gap-3">
                            <span className="text-[#236B4E] font-semibold">
                              {slot.availableUnits} left
                            </span>
                            <span className="font-bold text-[#141312]">
                              {formatInr(slot.finalPriceInr)}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Merchant Settlement Table */}
          <div className="border border-[#E5DDD0] bg-white p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-[#E5DDD0] pb-3">
              <h2 className="font-serif-display text-2xl text-[#141312]">
                Recent bookings
              </h2>
              <IndianRupee className="h-4 w-4 text-[#236B4E]" />
            </div>

            {data && data.bookings.length > 0 ? (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-[#E5DDD0] font-mono-data text-[10px] uppercase text-[#5A544C]">
                      <th className="py-2 pr-3">Booking Code</th>
                      <th className="py-2 pr-3">Guest</th>
                      <th className="py-2 pr-3">Status</th>
                      <th className="py-2 pr-3 text-right">Gross</th>
                      <th className="py-2 text-right">Net Payout</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E5DDD0]">
                    {data.bookings.map((b) => (
                      <tr key={b.id}>
                        <td className="py-2.5 pr-3 font-mono-data font-semibold text-[#141312]">
                          {b.freezmeBookingCode}
                        </td>
                        <td className="py-2.5 pr-3 text-[#5A544C]">
                          {b.user.name} ({b.quantity}x)
                        </td>
                        <td className="py-2.5 pr-3 font-mono-data">{b.status}</td>
                        <td className="py-2.5 pr-3 text-right font-mono-data">
                          {formatInr(b.totalPaidInr)}
                        </td>
                        <td className="py-2.5 text-right font-mono-data font-semibold text-[#236B4E]">
                          {formatInr(b.netPartnerPayoutInr)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-[#5A544C]">
                No bookings yet. When a guest books one of your slots, it shows up here with the
                amount you&apos;ll receive.
              </p>
            )}
          </div>
        </section>
      </div>
        </>
      )}
    </div>
  );
}
