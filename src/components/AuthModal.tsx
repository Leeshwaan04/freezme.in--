"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import { X, Loader2, Mail, ShieldCheck } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const RESEND_SECONDS = 45;

export function AuthModal() {
  const { authModalOpen, closeAuthModal, refreshUser } = useAuth();
  const [email, setEmail] = useState("");
  const [name, setName] = useState("");
  const [otpCode, setOtpCode] = useState("");
  const [otpRequested, setOtpRequested] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [resendIn, setResendIn] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [infoMsg, setInfoMsg] = useState<string | null>(null);
  const codeRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!authModalOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") closeAuthModal();
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [authModalOpen, closeAuthModal]);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    if (otpRequested) codeRef.current?.focus();
  }, [otpRequested]);

  if (!authModalOpen) return null;

  async function requestCode() {
    const res = await fetch("/api/auth/otp/request", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email }),
    });
    const data = (await res.json()) as { message?: string; error?: string };
    if (!res.ok) {
      setError(data.error || "Could not send your code.");
      return false;
    }
    setOtpRequested(true);
    setResendIn(RESEND_SECONDS);
    setInfoMsg(data.message || `We sent a 6-digit code to ${email}.`);
    return true;
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      if (!otpRequested) {
        await requestCode();
        return;
      }
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, code: otpCode, name: name.trim() || undefined }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || "That code didn't work.");
        return;
      }
      await refreshUser();
      setOtpRequested(false);
      setOtpCode("");
      closeAuthModal();
    } catch {
      setError("Network error. Please check your connection and try again.");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleResend() {
    setError(null);
    setInfoMsg(null);
    setSubmitting(true);
    try {
      await requestCode();
    } catch {
      setError("Network error. Please try again.");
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
      <div className="relative w-full max-w-md border border-[#E5DDD0] bg-[#FAF7F2] shadow-2xl animate-editorial-enter">
        <div className="flex items-start justify-between border-b border-[#E5DDD0] bg-white px-6 py-5">
          <div>
            <p className="font-mono-data text-[11px] uppercase tracking-[0.18em] text-[#D94E28]">
              Freezme Passport
            </p>
            <h2 id="auth-modal-title" className="font-serif-display mt-1 text-3xl text-[#141312]">
              Sign in with your email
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

        <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 p-6">
          <p className="text-sm text-[#5A544C]">
            No password needed. We&apos;ll email you a 6-digit code. New here? Your Freezme Passport is
            created automatically with <strong>+500 welcome points</strong>.
          </p>

          <div>
            <label htmlFor="auth-email" className="mb-1 block text-xs font-medium text-[#5A544C]">
              Email
            </label>
            <input
              id="auth-email"
              type="email"
              required
              autoComplete="email"
              autoFocus
              value={email}
              onChange={(e) => {
                setEmail(e.target.value);
                if (otpRequested) {
                  setOtpRequested(false);
                  setOtpCode("");
                }
              }}
              placeholder="you@domain.com"
              className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312] placeholder:text-[#5A544C]/60"
            />
          </div>

          {otpRequested && (
            <>
              <div>
                <label htmlFor="auth-name" className="mb-1 block text-xs font-medium text-[#5A544C]">
                  Your name <span className="font-normal">(optional, for new accounts)</span>
                </label>
                <input
                  id="auth-name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kabir Sharma"
                  className="w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-sm text-[#141312] placeholder:text-[#5A544C]/60"
                />
              </div>
              <div>
                <label htmlFor="auth-code" className="mb-1 block text-xs font-medium text-[#5A544C]">
                  6-digit code
                </label>
                <input
                  id="auth-code"
                  ref={codeRef}
                  type="text"
                  required
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  pattern="\d{6}"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  placeholder="123456"
                  className="font-mono-data w-full border border-[#E5DDD0] bg-white px-3.5 py-2.5 text-lg tracking-[0.3em] text-[#141312]"
                />
              </div>
            </>
          )}

          {infoMsg && (
            <div
              role="status"
              className="border border-[#236B4E]/30 bg-[#E6F4EE] px-3.5 py-2.5 text-xs font-medium text-[#236B4E]"
            >
              {infoMsg}
            </div>
          )}
          {error && (
            <div
              role="alert"
              className="border border-[#D94E28]/40 bg-[#D94E28]/10 px-3.5 py-2.5 text-xs font-medium text-[#B93D1B]"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || (otpRequested && otpCode.length !== 6)}
            className="flex w-full items-center justify-center gap-2 bg-[#D94E28] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#B93D1B] disabled:opacity-60"
          >
            {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
            {otpRequested ? "Verify & sign in" : "Email me a code"}
          </button>

          {otpRequested && (
            <button
              type="button"
              onClick={() => void handleResend()}
              disabled={resendIn > 0 || submitting}
              className="w-full text-xs font-medium text-[#5A544C] underline-offset-2 hover:underline disabled:no-underline disabled:opacity-60"
            >
              {resendIn > 0 ? `Resend code in ${resendIn}s` : "Didn't get it? Resend code"}
            </button>
          )}

          <p className="flex items-center gap-1.5 text-[11px] text-[#5A544C]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#236B4E]" />
            Codes expire in 10 minutes. We never share your email.
          </p>
        </form>
      </div>
    </div>
  );
}
