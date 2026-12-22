"use client";

import { useEffect, useState, type FormEvent } from "react";
import { X, Sparkles, ShieldCheck, Store, UserCheck, Loader2, Mail } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

export function AuthModal() {
  const { authModalOpen, closeAuthModal, loginWithDemo, refreshUser } = useAuth();
  const [tab, setTab] = useState<"LOGIN" | "OTP" | "REGISTER">("LOGIN");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [demoLoading, setDemoLoading] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!authModalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeAuthModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  if (!authModalOpen) return null;

  async function handleDemo(role: "CONSUMER" | "PARTNER" | "ADMIN") {
    setError(null);
    setDemoLoading(role);
    try {
      const u = await loginWithDemo(role);
      if (!u) {
        setError("Demo account is not seeded yet. Check database seed.");
      }
    } catch {
      setError("Failed to switch demo account.");
    } finally {
      setDemoLoading(null);
    }
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      if (tab === "OTP") {
        if (!otpRequested) {
          const res = await fetch("/api/auth/otp/request", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ email }),
          });
          const data = (await res.json()) as { message?: string; error?: string };
          if (!res.ok) {
            setError(data.error || "Could not send verification code.");
            return;
          }
          setOtpRequested(true);
          setInfoMsg(data.message || `6-digit code sent to ${email}.`);
          return;
        }

        const res = await fetch("/api/auth/otp/verify", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ email, code: otpCode, name: name.trim() || undefined }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          setError(data.error || "Verification code failed.");
          return;
        }
        await refreshUser();
        closeAuthModal();
        return;
      }

      const endpoint = tab === "LOGIN" ? "/api/auth/login" : "/api/auth/register";
      const payload =
        tab === "LOGIN" ? { email, password } : { name, email, password, phone: phone || undefined };

      const res = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "Authentication failed.");
        return;
      }
      await refreshUser();
      closeAuthModal();
    } catch {
      setError("Network error during authentication.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#141312]/60 p-4 backdrop-blur-[2px]"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeAuthModal();
      }}
    >
      <div className="relative w-full max-w-lg border border-[#E5DDD0] bg-[#FAF7F2] shadow-2xl animate-editorial-enter">
        <div className="flex items-start justify-between border-b border-[#E5DDD0] bg-white px-6 py-5">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.18em] text-[#D94E28]">
              Freezme Access &amp; Persona Switcher
            </p>
            <h2 id="auth-modal-title" className="font-serif-display mt-1 text-3xl text-[#141312]">
              Enter Mumbai Experience OS
            </h2>
          </div>
          <button
            type="button"
            onClick={closeAuthModal}
            className="border border-[#E5DDD0] p-2 text-[#5A544C] transition hover:border-[#141312] hover:text-[#141312]"
            aria-label="Close sign in dialog"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="p-6 space-y-6">
          {/* 1-Click Demo Switcher */}
          <div className="border border-[#E5DDD0] bg-[#F3ECE1]/70 p-4">
            <div className="flex items-center justify-between mb-3">
              <span className="text-xs font-semibold uppercase tracking-wider text-[#141312]">
                1-Click Demo Personas
              </span>
              <span className="font-mono-data text-[11px] text-[#5A544C]">Instant Session</span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={demoLoading !== null}
                onClick={() => void handleDemo("CONSUMER")}
                className="flex flex-col items-start gap-1 border border-[#E5DDD0] bg-white px-3 py-2.5 text-left transition hover:border-[#D94E28] hover:bg-[#FFFDF9] disabled:opacity-60"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#141312]">
                  {demoLoading === "CONSUMER" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E28]" />
                  ) : (
                    <UserCheck className="h-3.5 w-3.5 text-[#D94E28]" />
                  )}
                  Demo Consumer
                </span>
                <span className="font-mono-data text-[11px] text-[#5A544C]">Aarav • 890 pts</span>
              </button>

              <button
                type="button"
                disabled={demoLoading !== null}
                onClick={() => void handleDemo("PARTNER")}
                className="flex flex-col items-start gap-1 border border-[#E5DDD0] bg-white px-3 py-2.5 text-left transition hover:border-[#D94E28] hover:bg-[#FFFDF9] disabled:opacity-60"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#141312]">
                  {demoLoading === "PARTNER" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E28]" />
                  ) : (
                    <Store className="h-3.5 w-3.5 text-[#C98A2C]" />
                  )}
                  Demo Partner
                </span>
                <span className="font-mono-data text-[11px] text-[#5A544C]">Rhea • Merchant</span>
              </button>

              <button
                type="button"
                disabled={demoLoading !== null}
                onClick={() => void handleDemo("ADMIN")}
                className="flex flex-col items-start gap-1 border border-[#E5DDD0] bg-white px-3 py-2.5 text-left transition hover:border-[#D94E28] hover:bg-[#FFFDF9] disabled:opacity-60"
              >
                <span className="flex items-center gap-1.5 text-xs font-semibold text-[#141312]">
                  {demoLoading === "ADMIN" ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-[#D94E28]" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5 text-[#236B4E]" />
                  )}
                  Demo Admin
                </span>
                <span className="font-mono-data text-[11px] text-[#5A544C]">Ops &amp; Connect</span>
              </button>
            </div>
          </div>

          {/* Standard Email / Password & Passwordless OTP Tabs */}
          <div>
            <div className="flex flex-wrap border-b border-[#E5DDD0]">
              <button
                type="button"
                onClick={() => {
                  setTab("LOGIN");
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-wider border-b-2 transition ${
                  tab === "LOGIN"
                    ? "border-[#D94E28] text-[#141312]"
                    : "border-transparent text-[#5A544C] hover:text-[#141312]"
                }`}
              >
                Sign In with Email
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("OTP");
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-wider border-b-2 transition inline-flex items-center gap-1 ${
                  tab === "OTP"
                    ? "border-[#D94E28] text-[#141312]"
                    : "border-transparent text-[#5A544C] hover:text-[#141312]"
                }`}
              >
                <Mail className="h-3 w-3 text-[#1B6B4A]" />
                Email Code
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab("REGISTER");
                  setError(null);
                  setInfoMsg(null);
                }}
                className={`px-3.5 py-2 text-xs font-semibold uppercase tracking-wider border-b-2 transition ${
                  tab === "REGISTER"
                    ? "border-[#D94E28] text-[#141312]"
                    : "border-transparent text-[#5A544C] hover:text-[#141312]"
                }`}
              >
                New Passport (+500 pts)
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="mt-4 space-y-3.5">
              {(tab === "REGISTER" || (tab === "OTP" && otpRequested)) && (
                <div>
                  <label className="block text-xs font-medium text-[#5A544C] mb-1">
                    {tab === "OTP" ? "Your Name (Optional for new accounts)" : "Full Name"}
                  </label>
                  <input
                    type="text"
                    required={tab === "REGISTER"}
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Kabir Sharma"
                    className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312] placeholder:text-[#5A544C]/60"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-medium text-[#5A544C] mb-1">Email</label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => {
                    setEmail(e.target.value);
                    if (otpRequested) setOtpRequested(false);
                  }}
                  placeholder="you@domain.com"
                  className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312] placeholder:text-[#5A544C]/60"
                />
              </div>

              {tab === "OTP" ? (
                otpRequested ? (
                  <div>
                    <label className="block text-xs font-medium text-[#5A544C] mb-1">
                      6-Digit Email Verification Code
                    </label>
                    <input
                      type="text"
                      required
                      inputMode="numeric"
                      pattern="\d{6}"
                      maxLength={6}
                      value={otpCode}
                      onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                      placeholder="123456"
                      className="font-mono-data tracking-[0.22em] w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312]"
                    />
                  </div>
                ) : (
                  <p className="text-xs text-[#5A544C]">
                    We&apos;ll email a 1-tap 6-digit login code—zero password needed (new users get +500
                    Passport pts automatically).
                  </p>
                )
              ) : (
                <div>
                  <label className="block text-xs font-medium text-[#5A544C] mb-1">Password</label>
                  <input
                    type="password"
                    required
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312] placeholder:text-[#5A544C]/60"
                  />
                </div>
              )}

              {tab === "REGISTER" && (
                <div>
                  <label className="block text-xs font-medium text-[#5A544C] mb-1">
                    Phone (Optional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="+91 98200 00000"
                    className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312] placeholder:text-[#5A544C]/60"
                  />
                </div>
              )}

              {infoMsg && (
                <div className="border border-[#236B4E]/30 bg-[#E6F4EE] px-3.5 py-2.5 text-xs font-medium text-[#236B4E]">
                  {infoMsg}
                </div>
              )}

              {error && (
                <div className="border border-[#D94E28]/40 bg-[#D94E28]/10 px-3.5 py-2.5 text-xs font-medium text-[#B93D1B]">
                  {error}
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
              >
                {submitting ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Sparkles className="h-4 w-4" />
                )}
                {tab === "OTP"
                  ? otpRequested
                    ? "Verify Code & Sign In"
                    : "Send 6-Digit Email Code"
                  : tab === "LOGIN"
                    ? "Sign In to Freezme"
                    : "Create Freezme Passport"}
              </button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
