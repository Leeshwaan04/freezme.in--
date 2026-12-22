"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import {
  Award,
  CheckCircle2,
  UserCheck,
  Loader2,
  ArrowUpRight,
  ArrowDownRight,
  Sparkles,
  Save,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { formatInr, type PassportResponse } from "@/lib/client-types";

const MOOD_OPTIONS = [
  { id: "date-night", label: "Date night" },
  { id: "fun-with-friends", label: "Fun with friends" },
  { id: "relax-unwind", label: "Relax & unwind" },
  { id: "adventure", label: "Adventure" },
];

const CATEGORY_OPTIONS = ["DINING", "EVENTS", "MOVIES", "SPORTS", "ACTIVITIES", "STAYS"];

const NEIGHBORHOOD_OPTIONS = [
  "Bandra West",
  "Lower Parel",
  "Colaba",
  "Kala Ghoda",
  "Juhu",
  "Andheri West",
  "Powai",
  "Worli",
];

export default function PassportPage() {
  const { user, loginWithDemo, refreshUser, openAuthModal } = useAuth();
  const [data, setData] = useState<PassportResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [switchingDemo, setSwitchingDemo] = useState(false);

  // Preference Graph Form State
  const [preferredMoods, setPreferredMoods] = useState<string[]>(["date-night", "fun-with-friends"]);
  const [preferredCategories, setPreferredCategories] = useState<string[]>([
    "DINING",
    "EVENTS",
    "ACTIVITIES",
  ]);
  const [preferredNeighborhoods, setPreferredNeighborhoods] = useState<string[]>([
    "Bandra West",
    "Lower Parel",
  ]);
  const [minBudgetInr, setMinBudgetInr] = useState(800);
  const [maxBudgetInr, setMaxBudgetInr] = useState(3500);
  const [preferredRadiusKm, setPreferredRadiusKm] = useState(10);
  const [typicalGroupSize, setTypicalGroupSize] = useState(2);

  const [saving, setSaving] = useState(false);
  const [saveMessage, setSaveMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [upgradingPro, setUpgradingPro] = useState(false);
  const [proMessage, setProMessage] = useState<string | null>(null);
  const [liveGatewayMode, setLiveGatewayMode] = useState<"dodo-live" | "razorpay-live" | "sandbox-sim">("sandbox-sim");

  const loadPassport = useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/passport", { cache: "no-store", signal });
      const json = (await res.json()) as PassportResponse;
      if (signal?.aborted) return;
      setData(json);
      if (json.preferenceProfile) {
        setPreferredMoods(json.preferenceProfile.preferredMoods);
        setPreferredCategories(json.preferenceProfile.preferredCategories);
        setPreferredNeighborhoods(json.preferenceProfile.preferredNeighborhoods);
        setMinBudgetInr(json.preferenceProfile.minBudgetInr);
        setMaxBudgetInr(json.preferenceProfile.maxBudgetInr);
        setPreferredRadiusKm(json.preferenceProfile.preferredRadiusKm);
        setTypicalGroupSize(json.preferenceProfile.typicalGroupSize);
      }
    } catch {
      // Ignore aborted/transient network errors during route transitions
    } finally {
      if (!signal?.aborted) setLoading(false);
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    async function syncPassport() {
      try {
        const res = await fetch("/api/passport", {
          cache: "no-store",
          signal: controller.signal,
        });
        const json = (await res.json()) as PassportResponse;
        if (controller.signal.aborted) return;
        setData(json);
        if (json.preferenceProfile) {
          setPreferredMoods(json.preferenceProfile.preferredMoods);
          setPreferredCategories(json.preferenceProfile.preferredCategories);
          setPreferredNeighborhoods(json.preferenceProfile.preferredNeighborhoods);
          setMinBudgetInr(json.preferenceProfile.minBudgetInr);
          setMaxBudgetInr(json.preferenceProfile.maxBudgetInr);
          setPreferredRadiusKm(json.preferenceProfile.preferredRadiusKm);
          setTypicalGroupSize(json.preferenceProfile.typicalGroupSize);
        }
      } catch {
        // Ignore aborted background requests on rapid navigation
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    void syncPassport();
    fetch("/api/health", { cache: "no-store", signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((d: { paymentGateway?: "dodo-live" | "razorpay-live" | "sandbox-sim" } | null) => {
        if (!controller.signal.aborted && d?.paymentGateway) {
          setLiveGatewayMode(d.paymentGateway);
        }
      })
      .catch(() => undefined);
    return () => {
      controller.abort();
    };
  }, [user?.id]);

  // Verify returning Dodo checkout (?payment_id=pay_...)
  useEffect(() => {
    if (!user?.id || typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    const paymentId = sp.get("payment_id");
    const sessionId = sp.get("session_id");
    if (!paymentId && !sessionId) return;

    let active = true;
    async function verifyDodoReturn() {
      try {
        const res = await fetch("/api/payments/dodo/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            paymentId: paymentId ?? undefined,
            sessionId: sessionId ?? undefined,
          }),
        });
        const json = (await res.json()) as { message?: string; error?: string };
        if (!active) return;
        window.history.replaceState({}, "", "/passport");
        if (!res.ok) {
          setProMessage(json.error || "Could not verify Passport Pro payment.");
          return;
        }
        setProMessage(json.message || "Passport Pro activated!");
        await Promise.all([refreshUser(), loadPassport()]);
      } catch {
        if (active) setProMessage("Network error verifying Passport Pro payment.");
      }
    }
    void verifyDodoReturn();
    return () => {
      active = false;
    };
  }, [user?.id, loadPassport, refreshUser]);

  function toggleValue(list: string[], value: string, setter: (next: string[]) => void) {
    if (list.includes(value)) {
      if (list.length === 1) return; // Require at least 1 selected to match API schema min(1)
      setter(list.filter((v) => v !== value));
    } else {
      setter([...list, value]);
    }
  }

  async function handleDemoLogin() {
    setSwitchingDemo(true);
    await loginWithDemo("CONSUMER");
    await loadPassport();
    setSwitchingDemo(false);
  }

  async function handleActivatePro() {
    setUpgradingPro(true);
    setProMessage(null);
    try {
      if (liveGatewayMode === "dodo-live") {
        const res = await fetch("/api/payments/dodo/checkout", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ purpose: "PASSPORT_PRO" }),
        });
        const json = (await res.json()) as { checkoutUrl?: string; error?: string };
        if (!res.ok || !json.checkoutUrl) {
          setProMessage(json.error || "Could not start Dodo Passport Pro checkout.");
          return;
        }
        window.location.assign(json.checkoutUrl);
        return;
      }

      const res = await fetch("/api/passport/upgrade", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ plan: "QUARTERLY_299" }),
      });
      const json = (await res.json()) as { message?: string; error?: string };
      if (!res.ok) {
        setProMessage(json.error || "Could not activate Passport Pro.");
        return;
      }
      setProMessage(json.message || "Passport Pro activated!");
      await Promise.all([refreshUser(), loadPassport()]);
    } catch {
      setProMessage("Network error activating Passport Pro.");
    } finally {
      setUpgradingPro(false);
    }
  }

  async function handleSavePreferences(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setSaveMessage(null);
    try {
      const res = await fetch("/api/passport", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          preferredMoods,
          preferredCategories,
          preferredNeighborhoods,
          minBudgetInr,
          maxBudgetInr: Math.max(minBudgetInr + 200, maxBudgetInr),
          preferredRadiusKm,
          typicalGroupSize,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setSaveMessage({ ok: false, text: json.error || "Could not save preference graph." });
        return;
      }
      await refreshUser();
      setSaveMessage({
        ok: true,
        text: "Preference Graph saved! Discovery ranking on Home now reflects your updated taste.",
      });
    } catch {
      setSaveMessage({ ok: false, text: "Network error saving preference profile." });
    } finally {
      setSaving(false);
    }
  }

  const tier = data?.tier ?? "Explorer";
  const balance = data?.balance ?? 0;
  const nextMilestone = balance >= 1500 ? 1500 : balance >= 700 ? 1500 : 700;
  const tierProgress = Math.min(100, Math.round((balance / nextMilestone) * 100));

  return (
    <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      <div className="border-b border-[#E5DDD0] pb-6 space-y-2">
        <span className="font-mono-data inline-block border border-[#C98A2C]/40 bg-[#C98A2C]/15 px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#916014]">
          Freezme Intelligence · Cross-Category Rewards &amp; Taste Graph
        </span>
        <h1 className="font-serif-display text-4xl sm:text-5xl text-[#141312]">
          Freezme Passport
        </h1>
        <p className="text-sm text-[#5A544C] max-w-2xl">
          Earn 5% Passport points across every Mumbai category — dining, comedy, cinema, sports,
          activities, and stays — and tune the Preference Graph powering your personalized Discover
          ranking.
        </p>
      </div>

      {loading ? (
        <div className="h-64 animate-pulse border border-[#E5DDD0] bg-white" />
      ) : !data?.authenticated ? (
        <div className="border border-[#E5DDD0] bg-white p-10 text-center space-y-5">
          <Award className="mx-auto h-12 w-12 text-[#C98A2C]" />
          <div className="space-y-2 max-w-md mx-auto">
            <h2 className="font-serif-display text-3xl text-[#141312]">
              Access your Freezme Passport
            </h2>
            <p className="text-sm text-[#5A544C]">
              Sign in as Demo Consumer Aarav to inspect his 890 Passport points, cross-category
              ledger, and editable Mumbai Taste Graph.
            </p>
          </div>
          <div className="flex flex-wrap justify-center gap-3">
            <button
              type="button"
              disabled={switchingDemo}
              onClick={() => void handleDemoLogin()}
              className="inline-flex items-center gap-2 bg-[#D94E28] px-5 py-3 text-xs font-semibold text-white transition hover:bg-[#B93D1B]"
            >
              {switchingDemo ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <UserCheck className="h-4 w-4" />
              )}
              1-Click Demo Consumer Login (Aarav)
            </button>
            <button
              type="button"
              onClick={openAuthModal}
              className="border border-[#141312] bg-white px-5 py-3 text-xs font-semibold text-[#141312]"
            >
              Sign In / Create Passport
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* Passport Membership Card */}
          <section className="dusk-concierge-bg border border-[#C98A2C]/50 p-6 sm:p-8 text-[#FAF7F2] shadow-xl">
            <div className="flex flex-col gap-6 md:flex-row md:items-center md:justify-between">
              <div className="space-y-2">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 text-[#C98A2C]" />
                  <span className="font-mono-data text-xs uppercase tracking-[0.2em] text-[#C98A2C]">
                    Passport Tier · {tier}
                  </span>
                </div>
                <h2 className="font-serif-display text-3xl sm:text-4xl text-white">
                  {user?.name || "Mumbai Member"}
                </h2>
                <p className="font-mono-data text-xs text-[#FAF7F2]/75">
                  {user?.email} · 1 Point = ₹1 Checkout Value (up to 30% per booking)
                </p>
              </div>

              <div className="border border-[#C98A2C]/40 bg-white/5 p-5 sm:min-w-[260px] space-y-2">
                <span className="font-mono-data text-[10px] uppercase tracking-wider text-[#F4D08A]">
                  Available Balance
                </span>
                <div className="font-mono-data text-4xl font-bold text-white">
                  {balance.toLocaleString("en-IN")}{" "}
                  <span className="text-base font-normal text-[#C98A2C]">pts</span>
                </div>
                <div className="h-1.5 w-full bg-white/10">
                  <div
                    className="h-full bg-[#C98A2C] transition-all"
                    style={{ width: `${tierProgress}%` }}
                  />
                </div>
                <p className="font-mono-data text-[11px] text-[#FAF7F2]/70">
                  {tier === "Curator"
                    ? "Top Curator Tier unlocked!"
                    : `${Math.max(0, nextMilestone - balance)} pts to ${tier === "Explorer" ? "Insider (700)" : "Curator (1,500)"}`}
                </p>
              </div>
            </div>
          </section>

          {/* Freezme Passport Pro Paid Subscription Strip */}
          <section className="flex flex-col gap-5 border border-[#C98A2C]/50 bg-[#FFFDF8] p-5 sm:p-6 md:flex-row md:items-center md:justify-between">
            <div className="space-y-1.5 max-w-2xl">
              <div className="flex flex-wrap items-center gap-2">
                <span className="font-mono-data bg-[#141312] px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[#F4D08A]">
                  {data.passportProActive ? "ACTIVE MEMBER" : "FREEZME PASSPORT PRO"}
                </span>
                <span className="font-mono-data text-xs font-bold text-[#D94E28]">
                  ₹299 / 90 days
                </span>
              </div>
              <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312]">
                {data.passportProActive
                  ? "Passport Pro is active — ₹0 convenience fees & 2x rewards enabled"
                  : "Skip convenience fees across BookMyShow, District & direct Mumbai venues"}
              </h2>
              <p className="text-xs text-[#5A544C]">
                Unlock <strong>₹0 platform convenience fees</strong> on every checkout,{" "}
                <strong>2x Passport earn rate (10%)</strong>, priority Open Social Table seats, and{" "}
                <strong>+250 instant bonus points</strong> on activation.
              </p>
              {proMessage && (
                <p className="inline-flex items-center gap-1.5 bg-[#E6F4EE] px-3 py-1 text-xs font-semibold text-[#236B4E]">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  {proMessage}
                </p>
              )}
            </div>

            <div className="shrink-0">
              {data.passportProActive ? (
                <div className="border border-[#236B4E]/40 bg-[#E6F4EE] px-4 py-3 text-center">
                  <p className="font-mono-data text-xs font-bold text-[#236B4E]">PRO UNLOCKED</p>
                  {data.passportProExpiresAt && (
                    <p className="font-mono-data text-[10px] text-[#5A544C] mt-0.5">
                      Valid till{" "}
                      {new Date(data.passportProExpiresAt).toLocaleDateString("en-IN", {
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </p>
                  )}
                </div>
              ) : (
                <button
                  type="button"
                  disabled={upgradingPro}
                  onClick={() => void handleActivatePro()}
                  className="inline-flex items-center gap-2 bg-[#D94E28] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
                >
                  {upgradingPro ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Sparkles className="h-4 w-4" />
                  )}
                  Activate Passport Pro · ₹299
                </button>
              )}
            </div>
          </section>

          <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
            {/* Preference Graph Editor */}
            <section className="lg:col-span-7 border border-[#E5DDD0] bg-white p-6 space-y-5">
              <div>
                <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
                  Customer Preference Graph
                </p>
                <h2 className="font-serif-display mt-1 text-3xl text-[#141312]">
                  Tune Your Mumbai Taste Signals
                </h2>
                <p className="mt-1 text-xs text-[#5A544C]">
                  Saving updates <span className="font-mono-data">CustomerPreferenceProfile</span>{" "}
                  and immediately re-ranks Personalized Discovery on Home.
                </p>
              </div>

              <form onSubmit={(e) => void handleSavePreferences(e)} className="space-y-5">
                {/* Moods */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#141312] mb-2">
                    Preferred Moods
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {MOOD_OPTIONS.map((m) => {
                      const active = preferredMoods.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => toggleValue(preferredMoods, m.id, setPreferredMoods)}
                          className={`border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "border-[#D94E28] bg-[#D94E28] text-white"
                              : "border-[#E5DDD0] bg-[#FAF7F2] text-[#141312]"
                          }`}
                        >
                          {m.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Categories */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#141312] mb-2">
                    Preferred Categories
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {CATEGORY_OPTIONS.map((cat) => {
                      const active = preferredCategories.includes(cat);
                      return (
                        <button
                          key={cat}
                          type="button"
                          onClick={() =>
                            toggleValue(preferredCategories, cat, setPreferredCategories)
                          }
                          className={`font-mono-data border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "border-[#141312] bg-[#141312] text-white"
                              : "border-[#E5DDD0] bg-[#FAF7F2] text-[#5A544C]"
                          }`}
                        >
                          {cat}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Neighborhoods */}
                <div>
                  <label className="block text-xs font-bold uppercase tracking-wider text-[#141312] mb-2">
                    Preferred Mumbai Neighborhoods
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {NEIGHBORHOOD_OPTIONS.map((nb) => {
                      const active = preferredNeighborhoods.includes(nb);
                      return (
                        <button
                          key={nb}
                          type="button"
                          onClick={() =>
                            toggleValue(preferredNeighborhoods, nb, setPreferredNeighborhoods)
                          }
                          className={`border px-3 py-1.5 text-xs font-semibold transition ${
                            active
                              ? "border-[#236B4E] bg-[#E6F4EE] text-[#236B4E]"
                              : "border-[#E5DDD0] bg-[#FAF7F2] text-[#5A544C]"
                          }`}
                        >
                          {nb}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Numeric Sliders */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 border-t border-[#E5DDD0] pt-4">
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Min Per-Person Budget (₹)
                    </label>
                    <input
                      type="number"
                      min={200}
                      max={20000}
                      step={100}
                      value={minBudgetInr}
                      onChange={(e) => setMinBudgetInr(Number(e.target.value))}
                      className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Max Per-Person Budget (₹)
                    </label>
                    <input
                      type="number"
                      min={500}
                      max={50000}
                      step={100}
                      value={maxBudgetInr}
                      onChange={(e) => setMaxBudgetInr(Number(e.target.value))}
                      className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Preferred Radius ({preferredRadiusKm} km)
                    </label>
                    <input
                      type="range"
                      min={2}
                      max={30}
                      value={preferredRadiusKm}
                      onChange={(e) => setPreferredRadiusKm(Number(e.target.value))}
                      className="dusk-range w-full"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold text-[#5A544C] mb-1">
                      Typical Group Size
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={12}
                      value={typicalGroupSize}
                      onChange={(e) => setTypicalGroupSize(Number(e.target.value))}
                      className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-sm text-[#141312]"
                    />
                  </div>
                </div>

                {saveMessage && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-xs font-medium ${
                      saveMessage.ok
                        ? "bg-[#E6F4EE] text-[#236B4E]"
                        : "bg-[#D94E28]/10 text-[#B93D1B]"
                    }`}
                  >
                    <span className="inline-flex items-center gap-1.5">
                      <CheckCircle2 className="h-4 w-4" />
                      {saveMessage.text}
                    </span>
                    {saveMessage.ok && (
                      <Link href="/" className="font-bold underline">
                        View Ranked Discover →
                      </Link>
                    )}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex items-center gap-2 bg-[#D94E28] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  Save Preference Graph
                </button>
              </form>
            </section>

            {/* Cross-Category Points Ledger */}
            <section className="lg:col-span-5 border border-[#E5DDD0] bg-white p-6 space-y-4">
              <div className="flex items-center justify-between border-b border-[#E5DDD0] pb-3">
                <div>
                  <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#C98A2C]">
                    Unified Cross-Category Ledger
                  </p>
                  <h2 className="font-serif-display text-2xl text-[#141312]">
                    Points History ({data.ledger.length})
                  </h2>
                </div>
                <Sparkles className="h-5 w-5 text-[#C98A2C]" />
              </div>

              <div className="divide-y divide-[#E5DDD0] max-h-[540px] overflow-y-auto">
                {data.ledger.map((entry) => {
                  const isPositive = entry.pointsDelta >= 0;
                  return (
                    <div key={entry.id} className="flex items-start justify-between gap-3 py-3.5">
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-data border border-[#E5DDD0] bg-[#FAF7F2] px-2 py-0.5 text-[10px] font-semibold uppercase text-[#5A544C]">
                            {entry.category}
                          </span>
                          <span className="font-mono-data text-[10px] uppercase text-[#5A544C]">
                            {entry.type}
                          </span>
                        </div>
                        <p className="text-xs font-medium text-[#141312]">{entry.description}</p>
                        <p className="font-mono-data text-[10px] text-[#5A544C]">
                          {new Date(entry.createdAt).toLocaleDateString("en-IN", {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </p>
                      </div>

                      <span
                        className={`font-mono-data inline-flex items-center gap-0.5 text-sm font-bold shrink-0 ${
                          isPositive ? "text-[#236B4E]" : "text-[#B93D1B]"
                        }`}
                      >
                        {isPositive ? (
                          <ArrowUpRight className="h-3.5 w-3.5" />
                        ) : (
                          <ArrowDownRight className="h-3.5 w-3.5" />
                        )}
                        {isPositive ? `+${entry.pointsDelta}` : entry.pointsDelta}
                      </span>
                    </div>
                  );
                })}
              </div>

              <div className="border-t border-[#E5DDD0] pt-3 text-[11px] text-[#5A544C]">
                Tip: Redeem up to 30% of any experience subtotal ({formatInr(balance)} equivalent)
                inside the Unified Booking Checkout modal.
              </div>
            </section>
          </div>
        </>
      )}
    </div>
  );
}
