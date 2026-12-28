"use client";

import { use, useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { browser } from "react-dom";
import Link from "next/link";
import { ArrowLeft, ArrowRight, CircleAlert, Loader2, RotateCcw } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";
import { ABOUT_FIELD_IDS, AboutStep, type AboutField } from "@/components/crews/AboutStep";
import { ChoiceList } from "@/components/crews/ChoiceList";
import { EmailStep, type EmailPhase } from "@/components/crews/EmailStep";
import { JoinDone, type JoinDoneState } from "@/components/crews/JoinDone";
import { PayStep } from "@/components/crews/PayStep";
import { SlotStep, type SlotsState } from "@/components/crews/SlotStep";
import { JoinProgress } from "@/components/crews/JoinProgress";
import {
  QUIZ_STEP_PREFIX,
  clearStoredDraft,
  readStoredDraft,
  storeDraft,
  type JoinDraft,
} from "@/components/crews/joinDraft";
import { CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import { CREW_AREAS, CREW_FORMATS, CREW_QUESTIONS, labelFor } from "@/lib/crews/quiz";
import { crewJoinSchema } from "@/lib/crews/schema";
import type {
  CrewCheckoutResponse,
  CrewErrorResponse,
  CrewJoinResponse,
  CrewSeatView,
  CrewSlotsResponse,
  CrewVerifyResponse,
} from "@/lib/crews/types";

const QUIZ_STEPS = CREW_QUESTIONS.map((q) => `${QUIZ_STEP_PREFIX}${q.id}`);
const ADVANCE_MS = 250;
const RESEND_SECONDS = 45;
const ABOUT_ORDER: AboutField[] = ["firstName", "birthYear", "gender", "phone", "friendEmail", "acceptRules"];
const ABOUT_FORM = "crew-about-form";
const EMAIL_FORM = "crew-email-form";
const NETWORK_ERROR = "We couldn\u2019t reach Freezme. Check your connection and try again.";

const HEADINGS: Record<string, string> = {
  areas: "Which areas can you get to on a Saturday?",
  formats: "Which plans sound fun?",
  slot: "Pick a Saturday",
  about: "A little about you",
  email: "Confirm your email",
};

const HINTS: Record<string, string> = {
  areas: "Pick as many as you like. Each crew meets in one area.",
  formats: "Pick as many as you like. At the venue, everyone pays for their own order.",
  slot: `A seat is ${CREW_SEAT_PRICE_LABEL}, all taxes included; you pay on the last step to confirm it. Sign-ups close two days before each Saturday, so we can put the tables together.`,
  about: "This is all we need to seat you at the right table.",
  email: "One last step, so your crew details reach you.",
};

const NUMBER_WORDS = ["zero", "one", "two", "three", "four", "five"];

function stepsFor(includeEmail: boolean): string[] {
  return [...QUIZ_STEPS, "areas", "formats", "slot", "about", ...(includeEmail ? ["email"] : [])];
}

function sectionOf(step: string): string {
  if (step.startsWith(QUIZ_STEP_PREFIX)) return "The quiz";
  if (step === "areas" || step === "formats") return "Your plans";
  if (step === "slot") return "Your Saturday";
  if (step === "about") return "About you";
  if (step === "pay") return "Your seat";
  return "Your email";
}

/** Coming back from Dodo's checkout: /join?seat=…&payment_id=…&status=… */
export interface JoinReturn {
  seatId: string;
  paymentId: string | null;
}

const PAY_HEADING = "Pay for your seat";
const PAY_HINT = "Your seat is confirmed as soon as the payment goes through.";
const CHECK_ATTEMPTS = 8;
const CHECK_EVERY_MS = 2500;

type VerifyResult = { ok: true; data: CrewVerifyResponse } | { ok: false; status: number };

async function verifySeat(seatId: string, paymentId: string | null): Promise<VerifyResult> {
  try {
    const res = await fetch(`/api/crews/seats/${encodeURIComponent(seatId)}/verify`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(paymentId ? { paymentId } : {}),
    });
    if (!res.ok) return { ok: false, status: res.status };
    return { ok: true, data: (await res.json()) as CrewVerifyResponse };
  } catch {
    return { ok: false, status: 0 };
  }
}

function payloadOf(d: JoinDraft) {
  return {
    answers: d.answers,
    areas: d.areas,
    formats: d.formats,
    slotId: d.slotChosen ? d.slotId : null,
    firstName: d.firstName,
    birthYear: /^\d{4}$/.test(d.birthYear) ? Number(d.birthYear) : Number.NaN,
    gender: d.gender || "unsaid",
    phone: d.phone,
    friendEmail: d.friendEmail.trim(),
    acceptRules: d.acceptRules,
    marketingOptIn: d.marketingOptIn,
  };
}

async function fetchSlots(signal?: AbortSignal): Promise<SlotsState> {
  try {
    const res = await fetch("/api/crews/slots", { cache: "no-store", signal });
    if (!res.ok) return { status: "error" };
    const data = (await res.json()) as CrewSlotsResponse;
    return { status: "ready", slots: data.slots };
  } catch {
    return { status: "error" };
  }
}

type Problem = { field: AboutField; message: string } | { step: string; message: string };

/** The first thing to fix, in the order the flow asks for it. Uses the same schema as the API. */
function firstProblem(d: JoinDraft): Problem | null {
  for (const q of CREW_QUESTIONS) {
    const v = d.answers[q.id];
    const answered = q.kind === "single" ? typeof v === "string" : Array.isArray(v) && v.length > 0;
    if (!answered) return { step: `${QUIZ_STEP_PREFIX}${q.id}`, message: "Please answer this one first." };
  }
  if (d.areas.length === 0) return { step: "areas", message: "Pick at least one area." };
  if (d.formats.length === 0) return { step: "formats", message: "Pick at least one plan." };
  if (!d.slotChosen) return { step: "slot", message: "Pick a Saturday, or ask for the next one." };

  const found: Partial<Record<AboutField, string>> = {};
  if (!/^\d{4}$/.test(d.birthYear)) found.birthYear = "Please enter the year you were born, like 1998.";
  const parsed = crewJoinSchema.safeParse(payloadOf(d));
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const key = issue.path[0];
      if (typeof key === "string" && (ABOUT_ORDER as string[]).includes(key) && !found[key as AboutField]) {
        found[key as AboutField] = issue.message;
      }
    }
  }
  for (const field of ABOUT_ORDER) {
    const message = found[field];
    if (message) return { field, message };
  }
  if (!parsed.success) return { step: "about", message: parsed.error.issues[0]?.message ?? "Please check your answers." };
  return null;
}

export function JoinFlow({ initialSlotId, returned = null }: { initialSlotId: string | null; returned?: JoinReturn | null }) {
  // Answers are restored from this tab's sessionStorage, which only exists in the browser.
  use(browser("The quiz restores answers saved in this tab's sessionStorage."));

  const { user, loading: authLoading, refreshUser } = useAuth();
  const [draft, setDraft] = useState<JoinDraft>(() => {
    const stored = readStoredDraft();
    return initialSlotId ? { ...stored, slotId: initialSlotId, slotChosen: true } : stored;
  });
  const [slots, setSlots] = useState<SlotsState>({ status: "loading" });
  const [slotNotice, setSlotNotice] = useState<string | null>(null);
  const [aboutErrors, setAboutErrors] = useState<Partial<Record<AboutField, string>>>({});
  const [emailPhase, setEmailPhase] = useState<EmailPhase>("enter");
  const [code, setCode] = useState("");
  const [emailInfo, setEmailInfo] = useState<string | null>(null);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [resendIn, setResendIn] = useState(0);
  const [verifiedHere, setVerifiedHere] = useState(false);
  const [needsEmail, setNeedsEmail] = useState(false);
  const [busy, setBusy] = useState(false);
  const [submitError, setSubmitError] = useState<{ message: string; retry: boolean } | null>(null);
  const [done, setDone] = useState<JoinDoneState | null>(null);
  /** Step 13: the seat held while the person pays. */
  const [pay, setPay] = useState<CrewSeatView | null>(null);
  const [payNotice, setPayNotice] = useState<string | null>(null);
  /** Back from Dodo: checking the payment, or still waiting on it after a while. */
  const [checking, setChecking] = useState<"checking" | "slow" | null>(returned ? "checking" : null);

  const headingRef = useRef<HTMLHeadingElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  const timers = useRef<{ advance: number | null }>({ advance: null });

  const includeEmail = !user || verifiedHere || needsEmail;
  const steps = stepsFor(includeEmail);
  let index = steps.indexOf(draft.step);
  if (index === -1) index = draft.step === "email" ? steps.indexOf("about") : 0;
  const step = steps[index];
  const nextStep = steps[index + 1];
  // Picking a Saturday adds step 13, paying for the seat
  const willPay = draft.slotChosen && draft.slotId !== null;
  const total = steps.length + (willPay || pay ? 1 : 0);
  if (pay) index = total - 1;
  const question = step.startsWith(QUIZ_STEP_PREFIX)
    ? CREW_QUESTIONS.find((q) => `${QUIZ_STEP_PREFIX}${q.id}` === step)
    : undefined;
  const heading = pay ? PAY_HEADING : question ? question.prompt : (HEADINGS[step] ?? "");
  const viewKey = done ? "done" : checking ? "checking" : pay ? "pay" : step;
  const lastView = useRef(viewKey);

  // Keep answers across a refresh (cleared after a successful join).
  useEffect(() => {
    if (!done) storeDraft(draft);
  }, [draft, done]);

  // A ?slot= link has done its job once read; drop it so a refresh doesn't undo a later choice.
  useEffect(() => {
    if (initialSlotId) window.history.replaceState(null, "", "/join");
  }, [initialSlotId]);

  // Back from Dodo's checkout: ask the server (which asks Dodo) whether the seat is paid
  const returnedSeatId = returned?.seatId ?? null;
  const returnedPaymentId = returned?.paymentId ?? null;
  const runCheck = useCallback(
    async (isCancelled: () => boolean) => {
      if (!returnedSeatId) return;
      for (let attempt = 0; attempt < CHECK_ATTEMPTS; attempt++) {
        const result = await verifySeat(returnedSeatId, returnedPaymentId);
        if (isCancelled()) return;
        if (result.ok) {
          const { outcome, seat, firstName, areaLabels, email, emailSent } = result.data;
          if (outcome === "confirmed") {
            clearStoredDraft();
            setPay(null);
            setDone({ firstName, seat, emailSent, areaLabels, email });
            setChecking(null);
            return;
          }
          if (outcome === "not_placed") {
            setPay(null);
            setSlotNotice(
              `Your payment came through after that Saturday filled up, so we couldn’t keep your seat. Your ${CREW_SEAT_PRICE_LABEL} is refunded in full once our team approves it; we’ll email you. Pick another Saturday, or join the list for the next one.`
            );
            setDraft((d) => ({ ...d, slotId: null, slotChosen: false, step: "slot" }));
            setChecking(null);
            return;
          }
          if (outcome === "failed" && seat) {
            setPay(seat);
            setPayNotice("The payment didn’t go through, so nothing was taken. You can try again.");
            setChecking(null);
            return;
          }
        } else if (result.status === 401 || result.status === 403 || result.status === 404) {
          break;
        }
        await new Promise((resolve) => window.setTimeout(resolve, CHECK_EVERY_MS));
        if (isCancelled()) return;
      }
      setChecking("slow");
    },
    [returnedSeatId, returnedPaymentId]
  );

  useEffect(() => {
    if (!returnedSeatId) return;
    window.history.replaceState(null, "", "/join");
    let cancelled = false;
    const start = window.setTimeout(() => void runCheck(() => cancelled), 0);
    return () => {
      cancelled = true;
      window.clearTimeout(start);
    };
  }, [returnedSeatId, runCheck]);

  // Coming back with the browser's Back button from the checkout: the Pay button works again
  useEffect(() => {
    const onShow = (e: PageTransitionEvent) => {
      if (e.persisted) setBusy(false);
    };
    window.addEventListener("pageshow", onShow);
    return () => window.removeEventListener("pageshow", onShow);
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void fetchSlots(controller.signal).then((next) => {
      if (!controller.signal.aborted) setSlots(next);
    });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    if (resendIn <= 0) return;
    const t = window.setTimeout(() => setResendIn((n) => n - 1), 1000);
    return () => window.clearTimeout(t);
  }, [resendIn]);

  useEffect(() => {
    const t = timers.current;
    return () => {
      if (t.advance !== null) window.clearTimeout(t.advance);
    };
  }, []);

  // New screen: start at the top and move focus to its heading, so it's read out.
  useEffect(() => {
    if (lastView.current === viewKey) return;
    lastView.current = viewKey;
    window.scrollTo({ top: 0 });
    headingRef.current?.focus({ preventScroll: true });
  }, [viewKey]);

  useEffect(() => {
    if (emailPhase === "code") codeRef.current?.focus();
  }, [emailPhase]);

  const update = useCallback((patch: Partial<JoinDraft>) => setDraft((d) => ({ ...d, ...patch })), []);
  const goTo = useCallback((key: string) => setDraft((d) => ({ ...d, step: key })), []);

  function cancelAdvance() {
    if (timers.current.advance !== null) {
      window.clearTimeout(timers.current.advance);
      timers.current.advance = null;
    }
  }

  /** After a single pick, pause briefly so the choice is seen, then move on. */
  function advanceSoon() {
    const from = step;
    const to = nextStep;
    if (!to) return;
    cancelAdvance();
    timers.current.advance = window.setTimeout(() => {
      timers.current.advance = null;
      setDraft((d) => (d.step === from ? { ...d, step: to } : d));
    }, ADVANCE_MS);
  }

  function pickAnswer(optionId: string) {
    if (!question) return;
    setSubmitError(null);
    if (question.kind === "single") {
      setDraft((d) => ({ ...d, step, answers: { ...d.answers, [question.id]: optionId } }));
      advanceSoon();
      return;
    }
    const max = question.max ?? question.options.length;
    setDraft((d) => {
      const current = Array.isArray(d.answers[question.id]) ? (d.answers[question.id] as string[]) : [];
      const picked = current.includes(optionId)
        ? current.filter((x) => x !== optionId)
        : current.length < max
          ? [...current, optionId]
          : current;
      const answers = { ...d.answers };
      if (picked.length) answers[question.id] = picked;
      else delete answers[question.id];
      return { ...d, step, answers };
    });
  }

  function toggleIn(key: "areas" | "formats", id: string) {
    setDraft((d) => ({
      ...d,
      step,
      [key]: d[key].includes(id) ? d[key].filter((x) => x !== id) : [...d[key], id],
    }));
  }

  function pickSlot(slotId: string | null) {
    setSlotNotice(null);
    setSubmitError(null);
    setDraft((d) => ({ ...d, step, slotId, slotChosen: true }));
    advanceSoon();
  }

  function reloadSlots() {
    setSlots({ status: "loading" });
    void fetchSlots().then(setSlots);
  }

  function goBack() {
    cancelAdvance();
    setSubmitError(null);
    if (pay) {
      // Changing the Saturday: the old hold simply runs out
      setPay(null);
      setPayNotice(null);
      goTo("slot");
      return;
    }
    if (index > 0) goTo(steps[index - 1]);
  }

  const slotIsValid =
    draft.slotChosen &&
    (draft.slotId === null || slots.status !== "ready" || slots.slots.some((s) => s.id === draft.slotId));

  let canContinue = true;
  if (question) {
    const v = draft.answers[question.id];
    canContinue = question.kind === "single" ? typeof v === "string" : Array.isArray(v) && v.length > 0;
  } else if (step === "areas") canContinue = draft.areas.length > 0;
  else if (step === "formats") canContinue = draft.formats.length > 0;
  else if (step === "slot") canContinue = slotIsValid;

  function handleNext() {
    cancelAdvance();
    if (canContinue && nextStep) goTo(nextStep);
  }

  async function submitJoin() {
    setBusy(true);
    setSubmitError(null);
    try {
      const res = await fetch("/api/crews/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payloadOf(draft)),
      });
      const data = (await res.json().catch(() => null)) as CrewJoinResponse | CrewErrorResponse | null;
      if (res.ok && data && "ok" in data) {
        if (data.seat && data.seat.status !== "CONFIRMED") {
          // Step 13: the seat is held; pay to confirm it
          setPay(data.seat);
          setPayNotice(null);
          return;
        }
        clearStoredDraft();
        setDone({
          firstName: draft.firstName.trim(),
          seat: data.seat,
          emailSent: data.emailSent,
          areaLabels: draft.areas.map((a) => labelFor(CREW_AREAS, a)),
          email: draft.email.trim() || user?.email || null,
        });
        return;
      }
      const err: CrewErrorResponse =
        data && "error" in data ? data : { error: "We couldn\u2019t save your answers just now. Please try again." };

      if (res.status === 401 || err.code === "AUTH_REQUIRED") {
        await refreshUser();
        setNeedsEmail(true);
        setVerifiedHere(false);
        setEmailPhase("enter");
        setEmailError(err.error);
        goTo("email");
        return;
      }
      if (err.code === "SLOT_FULL" || err.code === "SLOT_CLOSED" || err.code === "AGE_RULE" || err.code === "PAYMENTS_UNAVAILABLE") {
        setSlotNotice(err.error);
        setDraft((d) => ({ ...d, slotId: null, slotChosen: false, step: "slot" }));
        reloadSlots();
        return;
      }
      if (err.code === "INVALID") {
        setSubmitError({ message: err.error, retry: false });
        goTo("about");
        return;
      }
      setSubmitError({ message: err.error, retry: true });
    } catch {
      setSubmitError({ message: NETWORK_ERROR, retry: true });
    } finally {
      setBusy(false);
    }
  }

  async function startCheckout() {
    if (!pay || busy) return;
    setBusy(true);
    setSubmitError(null);
    setPayNotice(null);
    try {
      const res = await fetch(`/api/crews/seats/${encodeURIComponent(pay.id)}/checkout`, { method: "POST" });
      const data = (await res.json().catch(() => null)) as CrewCheckoutResponse | CrewErrorResponse | null;
      if (res.ok && data && "checkoutUrl" in data) {
        // Off to Dodo's checkout; it sends the browser back to /join?seat=…
        window.location.assign(data.checkoutUrl);
        return;
      }
      const err: CrewErrorResponse =
        data && "error" in data ? data : { error: "We couldn’t open the payment just now. Please try again." };
      if (err.code === "SLOT_FULL" || err.code === "SLOT_CLOSED") {
        setPay(null);
        setSlotNotice(err.error);
        setDraft((d) => ({ ...d, slotId: null, slotChosen: false, step: "slot" }));
        reloadSlots();
      } else if (err.code === "ALREADY_PAID") {
        // Paid in another tab, or the webhook got here first: show the confirmed seat
        const result = await verifySeat(pay.id, null);
        if (result.ok && result.data.outcome === "confirmed") {
          const { seat, firstName, areaLabels, email, emailSent } = result.data;
          clearStoredDraft();
          setPay(null);
          setDone({ firstName, seat, emailSent, areaLabels, email });
          return;
        }
        setPayNotice(err.error);
      } else if (res.status === 401) {
        await refreshUser();
        setPay(null);
        setNeedsEmail(true);
        setEmailPhase("enter");
        setEmailError(err.error);
        goTo("email");
      } else {
        setPayNotice(err.error);
      }
    } catch {
      setPayNotice(NETWORK_ERROR);
    }
    setBusy(false);
  }

  async function handleAbout(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setSubmitError(null);
    const problem = firstProblem(draft);
    if (problem && "field" in problem) {
      setAboutErrors({ [problem.field]: problem.message });
      document.getElementById(ABOUT_FIELD_IDS[problem.field])?.focus();
      return;
    }
    setAboutErrors({});
    if (problem) {
      goTo(problem.step);
      return;
    }
    const signedIn = user ?? (authLoading ? await refreshUser() : null);
    if (signedIn && !needsEmail) {
      await submitJoin();
      return;
    }
    goTo("email");
  }

  async function requestCode() {
    const email = draft.email.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      setEmailError("Please enter a valid email address.");
      return;
    }
    setBusy(true);
    setEmailError(null);
    try {
      const res = await fetch("/api/auth/otp/request", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email }),
      });
      const data = (await res.json().catch(() => ({}))) as { message?: string; error?: string };
      if (!res.ok) {
        setEmailError(data.error || "We couldn\u2019t send a code just now. Please try again.");
        return;
      }
      setCode("");
      setEmailInfo(data.message ?? null);
      setResendIn(RESEND_SECONDS);
      setEmailPhase("code");
    } catch {
      setEmailError(NETWORK_ERROR);
    } finally {
      setBusy(false);
    }
  }

  async function handleEmail(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setEmailError(null);
    if (emailPhase === "enter") {
      await requestCode();
      return;
    }
    if (!/^\d{6}$/.test(code)) {
      setEmailError("Enter the 6-digit code from the email.");
      codeRef.current?.focus();
      return;
    }
    setBusy(true);
    try {
      const res = await fetch("/api/auth/otp/verify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          email: draft.email.trim().toLowerCase(),
          code,
          name: draft.firstName.trim() || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setEmailError(data.error || "That code didn\u2019t work. Please try again.");
        return;
      }
      await refreshUser();
      setVerifiedHere(true);
      setNeedsEmail(false);
    } catch {
      setEmailError(NETWORK_ERROR);
      return;
    } finally {
      setBusy(false);
    }
    await submitJoin();
  }

  const liveRegion = (
    <p aria-live="polite" className="sr-only">
      {done
        ? `You're in, ${done.firstName}.`
        : checking
          ? "Checking your payment."
          : `Step ${index + 1} of ${total}. ${heading}`}
    </p>
  );

  if (checking && !done) {
    const slow = checking === "slow";
    return (
      <div data-join-flow className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-2xl flex-col px-5 sm:px-6">
        {liveRegion}
        <JoinProgress filled={5} kicker={`Step ${total} of ${total}`} section="Your seat" />
        <div className="crew-rise flex-1 pb-10 pt-7 sm:pt-10">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="font-serif-display text-[2.35rem] leading-[1.04] text-ink outline-none sm:text-5xl"
          >
            {slow ? "Your payment is still being confirmed" : "Checking your payment"}
          </h1>
          {slow ? (
            <>
              <p className="mt-3 text-pretty text-[15px] leading-relaxed text-ink-muted">
                Sometimes this takes a minute or two. Your seat is still held for you. As soon as the payment is through,
                your crew page shows it and we email you.
              </p>
              <div className="mt-8 flex flex-col gap-4 sm:flex-row sm:items-center sm:gap-7">
                <button
                  type="button"
                  onClick={() => {
                    setChecking("checking");
                    void runCheck(() => false);
                  }}
                  className="inline-flex h-[3.25rem] items-center justify-center gap-2 bg-terracotta-strong px-6 text-[15px] font-semibold text-white transition-colors hover:bg-terracotta-hover"
                >
                  <RotateCcw className="h-4 w-4" aria-hidden="true" />
                  Check again
                </button>
                <Link
                  href="/my-crew"
                  className="inline-flex min-h-11 items-center text-[15px] font-semibold text-ink underline decoration-border-archival decoration-2 underline-offset-[6px] hover:decoration-ink"
                >
                  See your crew page
                </Link>
              </div>
            </>
          ) : (
            <p className="mt-3 flex items-center gap-2 text-[15px] text-ink-muted">
              <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
              One moment while Dodo Payments confirms it.
            </p>
          )}
        </div>
      </div>
    );
  }

  if (done) {
    return (
      <>
        {liveRegion}
        <JoinDone state={done} headingRef={headingRef} />
      </>
    );
  }

  let hint: string | undefined = pay ? PAY_HINT : HINTS[step];
  if (!pay && question?.kind === "multi") {
    const max = question.max ?? question.options.length;
    const picked = Array.isArray(draft.answers[question.id]) ? draft.answers[question.id].length : 0;
    hint =
      picked >= max
        ? `${picked} of ${max} picked. Tap one again to swap it.`
        : `${picked} of ${NUMBER_WORDS[max] ?? max} picked.`;
  }

  let primaryLabel = "Next";
  let formId: string | undefined;
  if (pay) {
    primaryLabel = `Pay ${CREW_SEAT_PRICE_LABEL}`;
    canContinue = true;
  } else if (step === "about") {
    formId = ABOUT_FORM;
    primaryLabel = user && !needsEmail ? "Join the crew" : "Next";
  } else if (step === "email") {
    formId = EMAIL_FORM;
    primaryLabel = emailPhase === "enter" ? "Email me a code" : "Confirm and join";
  }

  let body: ReactNode = null;
  if (pay) {
    body = <PayStep seat={pay} notice={payNotice} />;
  } else if (question) {
    const value = draft.answers[question.id];
    body = (
      <ChoiceList
        items={question.options}
        kind={question.kind}
        max={question.max}
        selected={typeof value === "string" ? [value] : (value ?? [])}
        onToggle={pickAnswer}
        labelledBy="step-heading"
      />
    );
  } else if (step === "areas" || step === "formats") {
    const list = step === "areas" ? CREW_AREAS : CREW_FORMATS;
    body = (
      <ChoiceList
        items={list}
        kind="multi"
        selected={draft[step]}
        onToggle={(id) => toggleIn(step, id)}
        labelledBy="step-heading"
      />
    );
  } else if (step === "slot") {
    body = (
      <SlotStep
        state={slots}
        areas={draft.areas}
        slotId={draft.slotId}
        slotChosen={draft.slotChosen}
        notice={slotNotice}
        onPick={pickSlot}
        onRetry={reloadSlots}
        labelledBy="step-heading"
      />
    );
  } else if (step === "about") {
    body = (
      <>
        <AboutStep
          formId={ABOUT_FORM}
          draft={draft}
          update={(patch) => {
            update(patch);
            if (Object.keys(aboutErrors).length) setAboutErrors({});
          }}
          errors={aboutErrors}
          onSubmit={handleAbout}
        />
        {user && !needsEmail && (
          <p className="mt-8 text-sm text-ink-muted">
            Joining as <strong className="font-semibold text-ink">{user.email}</strong>.
          </p>
        )}
      </>
    );
  } else if (step === "email") {
    body = (
      <EmailStep
        formId={EMAIL_FORM}
        phase={emailPhase}
        email={draft.email}
        onEmailChange={(v) => update({ email: v })}
        code={code}
        onCodeChange={setCode}
        codeRef={codeRef}
        info={emailInfo}
        error={emailError}
        resendIn={resendIn}
        busy={busy}
        onResend={() => void requestCode()}
        onChangeEmail={() => {
          setEmailPhase("enter");
          setEmailInfo(null);
          setEmailError(null);
          setCode("");
        }}
        onSubmit={handleEmail}
      />
    );
  }

  return (
    <div data-join-flow className="mx-auto flex min-h-[calc(100dvh-4rem)] w-full max-w-2xl flex-col px-5 sm:px-6">
      {liveRegion}

      <JoinProgress
        filled={1 + Math.floor((index * 5) / total)}
        kicker={
          <>
            Step {index + 1} of {total}
          </>
        }
        section={sectionOf(pay ? "pay" : step)}
      />

      <div key={pay ? "pay" : step} className="crew-rise flex-1 pb-10 pt-7 sm:pt-10">
        <h1
          ref={headingRef}
          id="step-heading"
          tabIndex={-1}
          className="font-serif-display text-[2.35rem] leading-[1.04] text-ink outline-none sm:text-5xl"
        >
          {heading}
        </h1>
        {hint && <p className="mt-3 text-pretty text-[15px] leading-relaxed text-ink-muted">{hint}</p>}
        <div className="mt-8">{body}</div>

        {submitError && !pay && (
          <div role="alert" className="mt-8 border border-terracotta-strong/50 bg-surface px-4 py-4">
            <p className="flex items-start gap-2 text-[15px] text-ink">
              <CircleAlert className="mt-0.5 h-4 w-4 shrink-0 text-terracotta-strong" aria-hidden="true" />
              {submitError.message}
            </p>
            {submitError.retry && (
              <button
                type="button"
                onClick={() => void submitJoin()}
                disabled={busy}
                className="mt-3 inline-flex min-h-11 items-center gap-2 text-[15px] font-semibold text-ink underline underline-offset-4 disabled:text-ink-muted"
              >
                <RotateCcw className="h-4 w-4" aria-hidden="true" />
                Try again
              </button>
            )}
          </div>
        )}
      </div>

      <div className="sticky bottom-0 z-10 -mx-5 border-t border-border-archival bg-canvas px-5 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 sm:static sm:mx-0 sm:bg-transparent sm:px-0 sm:pb-14 sm:pt-6">
        <div className="flex items-center justify-between gap-4">
          {index === 0 ? (
            <Link
              href="/"
              className="inline-flex min-h-12 items-center gap-2 px-1 text-[15px] font-semibold text-ink-muted transition hover:text-ink"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </Link>
          ) : (
            <button
              type="button"
              onClick={goBack}
              disabled={busy}
              className="inline-flex min-h-12 items-center gap-2 px-1 text-[15px] font-semibold text-ink-muted transition hover:text-ink disabled:opacity-50"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back
            </button>
          )}

          <button
            type={formId ? "submit" : "button"}
            form={formId}
            onClick={formId ? undefined : pay ? () => void startCheckout() : handleNext}
            disabled={!canContinue || busy}
            className="group inline-flex h-[3.25rem] min-w-[9.5rem] items-center justify-center gap-2 bg-terracotta-strong px-6 text-[15px] font-semibold text-white transition-colors hover:bg-terracotta-hover disabled:cursor-not-allowed disabled:bg-ink/10 disabled:text-ink-muted"
          >
            {busy ? (
              <>
                <Loader2 className="h-4 w-4 motion-safe:animate-spin" aria-hidden="true" />
                One moment
              </>
            ) : (
              <>
                {primaryLabel}
                <ArrowRight className="h-4 w-4 transition-transform group-enabled:group-hover:translate-x-0.5" aria-hidden="true" />
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
