"use client";

import type { FormEvent, Ref } from "react";
import { CircleAlert } from "lucide-react";
import { FormField, describedBy, inputClass } from "@/components/crews/FormField";

export type EmailPhase = "enter" | "code";

function ErrorLine({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <p role="alert" className="flex items-start gap-2 text-[15px] font-medium text-terracotta-strong">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      {error}
    </p>
  );
}

export function EmailStep({
  formId,
  phase,
  email,
  onEmailChange,
  code,
  onCodeChange,
  codeRef,
  info,
  error,
  resendIn,
  busy,
  onResend,
  onChangeEmail,
  onSubmit,
}: {
  formId: string;
  phase: EmailPhase;
  email: string;
  onEmailChange: (v: string) => void;
  code: string;
  onCodeChange: (v: string) => void;
  codeRef: Ref<HTMLInputElement>;
  info: string | null;
  error: string | null;
  resendIn: number;
  busy: boolean;
  onResend: () => void;
  onChangeEmail: () => void;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  return (
    <form id={formId} noValidate onSubmit={onSubmit} className="space-y-6">
      {phase === "enter" ? (
        <FormField
          id="crew-email"
          label="Your email"
          hint="We'll send a 6-digit code to confirm it's you. Your crew never sees your email."
        >
          <input
            id="crew-email"
            type="email"
            inputMode="email"
            autoComplete="email"
            placeholder="you@example.com"
            value={email}
            onChange={(e) => onEmailChange(e.target.value)}
            aria-describedby={describedBy("crew-email", { hint: true })}
            className={inputClass}
          />
        </FormField>
      ) : null}
      {phase === "enter" && <ErrorLine error={error} />}
      {phase === "code" && (
        <>
          <p className="text-[16px] leading-relaxed text-ink">
            {info ?? (
              <>
                We sent a 6-digit code to <strong className="font-semibold">{email}</strong>.
              </>
            )}{" "}
            <button
              type="button"
              onClick={onChangeEmail}
              className="font-semibold text-ink underline decoration-ink-muted underline-offset-4 hover:decoration-ink"
            >
              Use a different email
            </button>
          </p>
          <FormField id="crew-code" label="6-digit code" hint="It can take a minute to arrive. Check spam too.">
            <input
              id="crew-code"
              ref={codeRef}
              type="text"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9]*"
              maxLength={6}
              placeholder="······"
              value={code}
              onChange={(e) => onCodeChange(e.target.value.replace(/\D/g, "").slice(0, 6))}
              aria-describedby={describedBy("crew-code", { hint: true })}
              className={`${inputClass} max-w-[14rem] font-mono-data text-2xl tracking-[0.45em]`}
            />
          </FormField>
          <ErrorLine error={error} />
          <button
            type="button"
            onClick={onResend}
            disabled={resendIn > 0 || busy}
            className="min-h-11 text-[15px] font-semibold text-ink underline underline-offset-4 disabled:cursor-not-allowed disabled:text-ink-muted disabled:no-underline"
          >
            {resendIn > 0 ? `Send a new code in ${resendIn}s` : "Send a new code"}
          </button>
        </>
      )}

    </form>
  );
}
