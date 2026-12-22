"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  ShieldCheck,
  Activity,
  Database,
  Layers,
  CreditCard,
  Ticket,
  Search,
  Loader2,
  CheckCircle2,
  PauseCircle,
  PlayCircle,
  Plus,
} from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { formatInr, type AdminOverviewResponse, type AdminPartnerItem } from "@/lib/client-types";

export default function AdminConsolePage() {
  const { user, loginWithDemo } = useAuth();
  const [data, setData] = useState<AdminOverviewResponse | null>(null);
  const [switchingAdmin, setSwitchingAdmin] = useState(false);
  const [togglingPartnerId, setTogglingPartnerId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null);

  // Create Coupon Form
  const [code, setCode] = useState("BANDRA100");
  const [title, setTitle] = useState("₹100 off Bandra evening plans");
  const [discountType, setDiscountType] = useState<"FLAT" | "PERCENT">("FLAT");
  const [discountValue, setDiscountValue] = useState(100);
  const [maxDiscountInr, setMaxDiscountInr] = useState(300);
  const [minSpendInr, setMinSpendInr] = useState(800);
  const [creatingCoupon, setCreatingCoupon] = useState(false);

  const loadOverview = useCallback(async () => {
    const res = await fetch("/api/admin/overview", { cache: "no-store" });
    if (!res.ok) {
      setData(null);
      return;
    }
    const json = (await res.json()) as AdminOverviewResponse;
    setData(json);
  }, []);

  const isAdmin = user?.role === "ADMIN";
  const activeData = isAdmin ? data : null;
  const loading = isAdmin && activeData === null;

  useEffect(() => {
    if (!isAdmin) return;
    const controller = new AbortController();
    async function syncOverview() {
      try {
        const res = await fetch("/api/admin/overview", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        if (!res.ok) {
          setData(null);
          return;
        }
        const json = (await res.json()) as AdminOverviewResponse;
        if (!controller.signal.aborted) setData(json);
      } catch {
        // Ignore aborted background requests on rapid navigation
      }
    }
    void syncOverview();
    return () => {
      controller.abort();
    };
  }, [isAdmin, user?.id]);

  async function handleSwitchAdmin() {
    setSwitchingAdmin(true);
    await loginWithDemo("ADMIN");
    setSwitchingAdmin(false);
  }

  async function handleTogglePartner(partner: AdminPartnerItem) {
    const nextStatus = partner.status === "ACTIVE" ? "PAUSED" : "ACTIVE";
    setTogglingPartnerId(partner.id);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "TOGGLE_PARTNER",
          partnerId: partner.id,
          status: nextStatus,
        }),
      });
      const json = (await res.json()) as { error?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "Failed to toggle partner status." });
        return;
      }
      setFeedback({
        ok: true,
        text: `${partner.name} transitioned to ${nextStatus}. Supplier cache flushed.`,
      });
      await loadOverview();
    } finally {
      setTogglingPartnerId(null);
    }
  }

  async function handleCreateCoupon(e: FormEvent) {
    e.preventDefault();
    setCreatingCoupon(true);
    setFeedback(null);
    try {
      const res = await fetch("/api/admin/overview", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "CREATE_COUPON",
          code,
          title,
          discountType,
          discountValue,
          maxDiscountInr,
          minSpendInr,
        }),
      });
      const json = (await res.json()) as { coupon?: { code: string }; error?: string };
      if (!res.ok) {
        setFeedback({ ok: false, text: json.error || "Could not create coupon." });
        return;
      }
      setFeedback({ ok: true, text: `Coupon ${json.coupon?.code ?? code} activated.` });
      await loadOverview();
    } finally {
      setCreatingCoupon(false);
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-4 border-b border-[#E5DDD0] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <span className="font-mono-data inline-block border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            Freezme Core &amp; Connect Operations
          </span>
          <h1 className="font-serif-display text-4xl sm:text-5xl text-[#141312]">
            Admin &amp; Partner Integration Console
          </h1>
          <p className="text-sm text-[#5A544C]">
            Monitor the 3-Tier Data Architecture, toggle live{" "}
            <span className="font-mono-data">MarketplacePartner</span> adapters, manage coupons, and
            inspect 30-day validation telemetry.
          </p>
        </div>

        {!isAdmin && (
          <button
            type="button"
            disabled={switchingAdmin}
            onClick={() => void handleSwitchAdmin()}
            className="inline-flex items-center gap-2 bg-[#1A2130] px-4 py-3 text-xs font-semibold text-white transition hover:bg-[#D94E28]"
          >
            {switchingAdmin ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <ShieldCheck className="h-4 w-4 text-[#236B4E]" />
            )}
            Switch to Demo Admin
          </button>
        )}
      </div>

      {!isAdmin ? (
        <div className="border border-[#C98A2C] bg-[#FFFDF8] p-8 text-center space-y-4">
          <ShieldCheck className="mx-auto h-10 w-10 text-[#236B4E]" />
          <div className="space-y-1.5 max-w-lg mx-auto">
            <h2 className="font-serif-display text-3xl text-[#141312]">
              Admin Authorization Required
            </h2>
            <p className="text-xs leading-relaxed text-[#5A544C]">
              Platform transactions, partner adapter switches, coupons, and search analytics are
              restricted to Admin accounts.
            </p>
          </div>
          <button
            type="button"
            disabled={switchingAdmin}
            onClick={() => void handleSwitchAdmin()}
            className="inline-flex items-center gap-2 bg-[#141312] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#D94E28] disabled:opacity-60"
          >
            {switchingAdmin ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <ShieldCheck className="h-3.5 w-3.5 text-[#236B4E]" />
            )}
            Demo Admin Login
          </button>
        </div>
      ) : (
        <>

      {feedback && (
        <div
          className={`flex items-center gap-2 border px-4 py-3 text-xs font-medium ${
            feedback.ok
              ? "border-[#236B4E]/40 bg-[#E6F4EE] text-[#236B4E]"
              : "border-[#D94E28]/40 bg-[#D94E28]/10 text-[#B93D1B]"
          }`}
        >
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{feedback.text}</span>
        </div>
      )}

      {/* 1. 3-Tier Architecture Monitor */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
        <div className="border border-[#E5DDD0] bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5A544C]">
            <span>Tier 1 · Canonical Catalog</span>
            <Database className="h-4 w-4 text-[#D94E28]" />
          </div>
          <p className="font-mono-data text-3xl font-bold text-[#141312]">
            {data?.tiers.catalogCount ?? "—"}
          </p>
          <p className="text-xs text-[#5A544C]">
            Freezme-owned normalized experiences (<span className="font-mono-data">FRZ-MUM-*</span>)
          </p>
        </div>

        <div className="border border-[#E5DDD0] bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5A544C]">
            <span>Tier 2 · Live Inventory Slots</span>
            <Layers className="h-4 w-4 text-[#236B4E]" />
          </div>
          <p className="font-mono-data text-3xl font-bold text-[#236B4E]">
            {data?.tiers.liveSlotCount ?? "—"}
          </p>
          <p className="text-xs text-[#5A544C]">
            Short-TTL active supplier quotes &amp; availability feeds
          </p>
        </div>

        <div className="border border-[#E5DDD0] bg-white p-5 space-y-2">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-[#5A544C]">
            <span>Tier 3 · Transactions</span>
            <CreditCard className="h-4 w-4 text-[#C98A2C]" />
          </div>
          <p className="font-mono-data text-3xl font-bold text-[#141312]">
            {data?.tiers.transactionCount ?? "—"}
          </p>
          <p className="text-xs text-[#5A544C]">
            Immutable booking, hold, payment &amp; refund ledger entries
          </p>
        </div>
      </section>

      {/* 2. Partner Integration Engine (MarketplacePartner Registry) */}
      <section className="border border-[#E5DDD0] bg-white p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E5DDD0] pb-3">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
              Freezme Connect · Adapter Registry
            </p>
            <h2 className="font-serif-display text-2xl sm:text-3xl text-[#141312]">
              MarketplacePartner Adapters ({data?.partners.length ?? 0})
            </h2>
          </div>
          <span className="inline-flex items-center gap-1.5 font-mono-data text-xs text-[#236B4E]">
            <Activity className="h-3.5 w-3.5" />
            Live capability matrix
          </span>
        </div>

        {loading ? (
          <div className="h-48 animate-pulse bg-[#E5DDD0]/40" />
        ) : (
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {(data?.partners ?? []).map((p) => {
              const isActive = p.status === "ACTIVE";
              return (
                <div
                  key={p.id}
                  className={`border p-4 space-y-3 ${
                    isActive ? "border-[#E5DDD0] bg-[#FAF7F2]/50" : "border-[#D94E28]/40 bg-[#D94E28]/5"
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono-data text-xs font-bold text-[#141312]">
                          {p.code}
                        </span>
                        <span
                          className={`font-mono-data px-2 py-0.5 text-[10px] font-bold uppercase ${
                            isActive
                              ? "bg-[#E6F4EE] text-[#236B4E]"
                              : "bg-[#D94E28]/15 text-[#B93D1B]"
                          }`}
                        >
                          {p.status}
                        </span>
                        <span className="font-mono-data border border-[#E5DDD0] bg-white px-2 py-0.5 text-[10px] text-[#5A544C]">
                          {p.supplyStage.replace(/_/g, " ")}
                        </span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold text-[#141312]">{p.name}</h3>
                    </div>

                    <button
                      type="button"
                      disabled={togglingPartnerId === p.id}
                      onClick={() => void handleTogglePartner(p)}
                      className={`inline-flex items-center gap-1.5 border px-3 py-1.5 text-xs font-semibold transition ${
                        isActive
                          ? "border-[#E5DDD0] bg-white text-[#5A544C] hover:border-[#B93D1B] hover:text-[#B93D1B]"
                          : "border-[#236B4E] bg-[#236B4E] text-white"
                      }`}
                    >
                      {togglingPartnerId === p.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : isActive ? (
                        <PauseCircle className="h-3.5 w-3.5" />
                      ) : (
                        <PlayCircle className="h-3.5 w-3.5" />
                      )}
                      {isActive ? "Pause" : "Activate"}
                    </button>
                  </div>

                  {/* Capability Chips */}
                  <div className="flex flex-wrap gap-1.5 font-mono-data text-[10px]">
                    {[
                      { label: "search", ok: p.supportsSearch },
                      { label: "availability", ok: p.supportsAvailability },
                      { label: "pricing", ok: p.supportsPricing },
                      { label: "createBooking", ok: p.supportsCreateBooking },
                      { label: "cancelBooking", ok: p.supportsCancelBooking },
                    ].map((cap) => (
                      <span
                        key={cap.label}
                        className={`border px-2 py-0.5 ${
                          cap.ok
                            ? "border-[#236B4E]/30 bg-[#E6F4EE] text-[#236B4E]"
                            : "border-[#E5DDD0] bg-white text-[#5A544C]/60 line-through"
                        }`}
                      >
                        {cap.label}
                      </span>
                    ))}
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#E5DDD0] pt-2 font-mono-data text-[11px] text-[#5A544C]">
                    <span>
                      Latency: <strong className="text-[#141312]">{p.avgLatencyMs} ms</strong> ·
                      Comm: <strong className="text-[#141312]">{(p.commissionBps / 100).toFixed(1)}%</strong>
                    </span>
                    <span>
                      {p._count.catalogExperiences} catalog · {p._count.liveSlots} slots ·{" "}
                      {p._count.bookings} orders
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Validation & Intelligence Funnel */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
          {[
            { label: "Waitlist Leads", value: data?.validationMetrics.waitlistCount ?? "—" },
            { label: "Venue Leads (B2B)", value: data?.validationMetrics.merchantLeadCount ?? 0 },
            { label: "AI Itineraries", value: data?.validationMetrics.itineraryCount ?? "—" },
            { label: "Group Plans", value: data?.validationMetrics.groupPlanCount ?? "—" },
            {
              label: "Confirmed GMV",
              value: data ? formatInr(data.validationMetrics.gmvInr) : "—",
            },
            {
              label: "Net Commission",
              value: data ? formatInr(data.validationMetrics.commissionInr) : "—",
            },
          ].map((m) => (
          <div key={m.label} className="border border-[#E5DDD0] bg-[#F3ECE1]/65 p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5A544C]">
              {m.label}
            </p>
            <p className="font-mono-data mt-1 text-xl font-bold text-[#141312]">{m.value}</p>
          </div>
        ))}
        </div>
      </section>

      {/* Conversion & Growth Funnel Telemetry */}
      <section className="border border-[#E5DDD0] bg-white p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
            Analytics Funnel Telemetry (Live Postgres Events)
          </p>
          <span className="font-mono-data text-[11px] text-[#5A544C]">
            Concierge → Hold → Paid → Open Table → Pro
          </span>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
          {[
            { key: "CONCIERGE_GENERATED", label: "Concierge Plans" },
            { key: "WAITLIST_LEAD_CAPTURED", label: "Consumer Leads" },
            { key: "MERCHANT_LEAD_SUBMITTED", label: "B2B Venue Leads" },
            { key: "OTP_LOGIN_VERIFIED", label: "OTP Sign-Ins" },
            { key: "CHECKOUT_HOLD_RESERVED", label: "Holds Reserved" },
            { key: "PAYMENT_CONFIRMED", label: "Paid Bookings" },
            { key: "OPEN_TABLE_JOINED", label: "Open Table Joins" },
            { key: "PASSPORT_PRO_UPGRADED", label: "Passport Pro" },
          ].map((ev) => (
            <div key={ev.key} className="border border-[#E5DDD0] bg-[#FAF7F2] p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5A544C]">
                {ev.label}
              </p>
              <p className="font-mono-data mt-1 text-xl font-bold text-[#141312]">
                {data?.analyticsFunnel?.[ev.key] ?? 0}
              </p>
            </div>
          ))}
        </div>
      </section>

      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* SearchLog Stream */}
        <section className="lg:col-span-7 border border-[#E5DDD0] bg-white p-6 space-y-4">
          <div className="flex items-center justify-between border-b border-[#E5DDD0] pb-3">
            <h2 className="font-serif-display text-2xl text-[#141312]">
              Live Intent &amp; SearchLog Stream
            </h2>
            <Search className="h-4 w-4 text-[#D94E28]" />
          </div>

          <div className="divide-y divide-[#E5DDD0] max-h-[380px] overflow-y-auto">
            {(data?.recentSearches ?? []).map((log) => (
              <div key={log.id} className="py-3 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-data text-[10px] font-bold uppercase text-[#D94E28]">
                    {log.source}
                  </span>
                  <span className="font-mono-data text-[10px] text-[#5A544C]">
                    {log.resultCount} matches ·{" "}
                    {new Date(log.createdAt).toLocaleTimeString("en-IN", {
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </span>
                </div>
                <p className="text-xs font-medium text-[#141312]">&ldquo;{log.queryText}&rdquo;</p>
              </div>
            ))}
          </div>
        </section>

        {/* Coupon Manager */}
        <section className="lg:col-span-5 border border-[#E5DDD0] bg-white p-6 space-y-5">
          <div className="flex items-center justify-between border-b border-[#E5DDD0] pb-3">
            <h2 className="font-serif-display text-2xl text-[#141312]">Coupon Manager</h2>
            <Ticket className="h-4 w-4 text-[#C98A2C]" />
          </div>

          <div className="space-y-2 max-h-48 overflow-y-auto">
            {(data?.coupons ?? []).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs"
              >
                <div>
                  <span className="font-mono-data font-bold text-[#141312]">{c.code}</span>
                  <p className="text-[11px] text-[#5A544C]">{c.title}</p>
                </div>
                <span className="font-mono-data font-semibold text-[#236B4E]">
                  {c.discountType === "PERCENT"
                    ? `${c.discountValue}% (max ₹${c.maxDiscountInr})`
                    : `₹${c.discountValue} off`}
                </span>
              </div>
            ))}
          </div>

          <form onSubmit={(e) => void handleCreateCoupon(e)} className="space-y-3 border-t border-[#E5DDD0] pt-4">
            <h3 className="text-xs font-bold uppercase tracking-wider text-[#141312]">
              Create Promotional Coupon
            </h3>
            <div className="grid grid-cols-2 gap-2.5">
              <input
                type="text"
                required
                minLength={3}
                value={code}
                onChange={(e) => setCode(e.target.value.toUpperCase())}
                placeholder="CODE"
                className="font-mono-data border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs uppercase text-[#141312]"
              />
              <select
                value={discountType}
                onChange={(e) => setDiscountType(e.target.value as "FLAT" | "PERCENT")}
                className="border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
              >
                <option value="FLAT">FLAT (₹)</option>
                <option value="PERCENT">PERCENT (%)</option>
              </select>
              <input
                type="text"
                required
                minLength={4}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Coupon title"
                className="col-span-2 border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-2 text-xs text-[#141312]"
              />
              <div>
                <label className="block text-[10px] text-[#5A544C] mb-0.5">Value</label>
                <input
                  type="number"
                  min={5}
                  value={discountValue}
                  onChange={(e) => setDiscountValue(Number(e.target.value))}
                  className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs text-[#141312]"
                />
              </div>
              <div>
                <label className="block text-[10px] text-[#5A544C] mb-0.5">Min Spend (₹)</label>
                <input
                  type="number"
                  min={0}
                  value={minSpendInr}
                  onChange={(e) => setMinSpendInr(Number(e.target.value))}
                  className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs text-[#141312]"
                />
              </div>
              <div className="col-span-2">
                <label className="block text-[10px] text-[#5A544C] mb-0.5">Max Discount Cap (₹)</label>
                <input
                  type="number"
                  min={50}
                  value={maxDiscountInr}
                  onChange={(e) => setMaxDiscountInr(Number(e.target.value))}
                  className="font-mono-data w-full border border-[#E5DDD0] bg-[#FAF7F2] px-3 py-1.5 text-xs text-[#141312]"
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={creatingCoupon}
              className="flex w-full items-center justify-center gap-1.5 bg-[#141312] px-4 py-2.5 text-xs font-semibold text-white transition hover:bg-[#D94E28]"
            >
              {creatingCoupon ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Create Coupon
            </button>
          </form>
        </section>
      </div>
        </>
      )}
    </div>
  );
}
