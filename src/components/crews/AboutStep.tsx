"use client";

import type { FormEvent, ReactNode } from "react";
import Link from "next/link";
import { Check } from "lucide-react";
import { FieldError, FormField, describedBy, inputClass } from "@/components/crews/FormField";
import type { JoinDraft } from "@/components/crews/joinDraft";
import { CREW_GENDERS } from "@/lib/crews/quiz";

export type AboutField = "firstName" | "birthYear" | "gender" | "phone" | "friendEmail" | "acceptRules";

export const ABOUT_FIELD_IDS: Record<AboutField, string> = {
  firstName: "crew-first-name",
  birthYear: "crew-birth-year",
  gender: "crew-gender-woman",
  phone: "crew-phone",
  friendEmail: "crew-friend-email",
  acceptRules: "crew-accept-rules",
};

function Tickbox({
  id,
  checked,
  onChange,
  invalid,
  describedById,
  children,
}: {
  id: string;
  checked: boolean;
  onChange: (v: boolean) => void;
  invalid?: boolean;
  describedById?: string;
  children: ReactNode;
}) {
  return (
    <div className="flex items-start gap-3.5">
      <span className="relative mt-0.5 flex h-6 w-6 shrink-0">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          aria-invalid={invalid || undefined}
          aria-describedby={describedById}
          className="peer h-6 w-6 cursor-pointer appearance-none border border-ink-muted/60 bg-surface transition-colors checked:border-terracotta-strong checked:bg-terracotta-strong aria-[invalid=true]:border-terracotta-strong"
        />
        <Check
          className="pointer-events-none absolute inset-0 m-auto hidden h-3.5 w-3.5 text-white peer-checked:block"
          strokeWidth={3}
          aria-hidden="true"
        />
      </span>
      <label htmlFor={id} className="cursor-pointer text-[15px] leading-relaxed text-ink">
        {children}
      </label>
    </div>
  );
}

export function AboutStep({
  formId,
  draft,
  update,
  errors,
  onSubmit,
}: {
  formId: string;
  draft: JoinDraft;
  update: (patch: Partial<JoinDraft>) => void;
  errors: Partial<Record<AboutField, string>>;
  onSubmit: (e: FormEvent<HTMLFormElement>) => void;
}) {
  const ids = ABOUT_FIELD_IDS;

  return (
    <form id={formId} noValidate onSubmit={onSubmit} className="space-y-8">
      <FormField id={ids.firstName} label="First name" hint="Your crew sees only this." error={errors.firstName}>
        <input
          id={ids.firstName}
          type="text"
          autoComplete="given-name"
          autoCapitalize="words"
          maxLength={40}
          value={draft.firstName}
          onChange={(e) => update({ firstName: e.target.value })}
          aria-invalid={Boolean(errors.firstName) || undefined}
          aria-describedby={describedBy(ids.firstName, { hint: true, error: errors.firstName })}
          className={inputClass}
        />
      </FormField>

      <FormField id={ids.birthYear} label="Year you were born" hint="We only ask for the year." error={errors.birthYear}>
        <input
          id={ids.birthYear}
          type="text"
          inputMode="numeric"
          autoComplete="bday-year"
          placeholder="1998"
          maxLength={4}
          value={draft.birthYear}
          onChange={(e) => update({ birthYear: e.target.value.replace(/\D/g, "").slice(0, 4) })}
          aria-invalid={Boolean(errors.birthYear) || undefined}
          aria-describedby={describedBy(ids.birthYear, { hint: true, error: errors.birthYear })}
          className={`${inputClass} max-w-[10rem] font-mono-data tracking-[0.12em]`}
        />
      </FormField>

      <fieldset aria-describedby={describedBy("crew-gender", { hint: true, error: errors.gender })}>
        <legend className="text-[15px] font-semibold text-ink">
          Gender <span className="font-normal text-ink-muted">(optional)</span>
        </legend>
        <p id="crew-gender-hint" className="mt-1 text-sm leading-snug text-ink-muted">
          Only used for one safety rule: a woman is never the only woman at a table. Skip it if you like.
        </p>
        <div className="mt-3 flex flex-wrap gap-2.5">
          {CREW_GENDERS.map((g) => (
            <label key={g.id} className="relative cursor-pointer">
              <input
                id={`crew-gender-${g.id}`}
                type="radio"
                name="crew-gender"
                value={g.id}
                checked={draft.gender === g.id}
                onChange={() => update({ gender: g.id })}
                className="peer sr-only"
              />
              <span className="flex min-h-12 items-center border border-border-archival bg-surface/70 px-4 text-[15px] font-medium text-ink transition-colors hover:border-ink peer-checked:border-ink peer-checked:bg-surface peer-checked:shadow-[inset_0_0_0_1px_#141312] peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-terracotta">
                {g.label}
              </span>
            </label>
          ))}
        </div>
        {errors.gender && <FieldError id="crew-gender-error">{errors.gender}</FieldError>}
      </fieldset>

      <FormField
        id={ids.phone}
        label="WhatsApp number"
        hint="Your crew details arrive on WhatsApp and email. We never share your number with your crew."
        error={errors.phone}
      >
        <div className="flex">
          <span className="flex h-14 items-center border border-r-0 border-border-archival bg-sand px-3.5 font-mono-data text-[15px] text-ink">
            +91
          </span>
          <input
            id={ids.phone}
            type="tel"
            inputMode="numeric"
            autoComplete="tel-national"
            placeholder="98765 43210"
            maxLength={11}
            value={draft.phone}
            onChange={(e) => update({ phone: e.target.value.replace(/[^\d ]/g, "").slice(0, 11) })}
            aria-invalid={Boolean(errors.phone) || undefined}
            aria-describedby={describedBy(ids.phone, { hint: true, error: errors.phone })}
            className={`${inputClass} font-mono-data tracking-[0.06em]`}
          />
        </div>
      </FormField>

      <FormField
        id={ids.friendEmail}
        label={
          <>
            Coming with a friend? Their email <span className="font-normal text-ink-muted">(optional)</span>
          </>
        }
        hint="Ask them to take the quiz too. We'll seat you together."
        error={errors.friendEmail}
      >
        <input
          id={ids.friendEmail}
          type="email"
          autoComplete="off"
          inputMode="email"
          placeholder="friend@example.com"
          value={draft.friendEmail}
          onChange={(e) => update({ friendEmail: e.target.value })}
          aria-invalid={Boolean(errors.friendEmail) || undefined}
          aria-describedby={describedBy(ids.friendEmail, { hint: true, error: errors.friendEmail })}
          className={inputClass}
        />
      </FormField>

      <div className="space-y-4 border-t border-border-archival pt-7">
        <div>
          <Tickbox
            id={ids.acceptRules}
            checked={draft.acceptRules}
            onChange={(v) => update({ acceptRules: v })}
            invalid={Boolean(errors.acceptRules)}
            describedById={errors.acceptRules ? `${ids.acceptRules}-error` : undefined}
          >
            I&rsquo;m 18 or older and I agree to the{" "}
            <Link href="/terms#crews" target="_blank" className="font-semibold underline underline-offset-4">
              crew rules
            </Link>{" "}
            and the{" "}
            <Link href="/privacy" target="_blank" className="font-semibold underline underline-offset-4">
              privacy policy
            </Link>
            .
          </Tickbox>
          {errors.acceptRules && <FieldError id={`${ids.acceptRules}-error`}>{errors.acceptRules}</FieldError>}
        </div>
        <Tickbox id="crew-news" checked={draft.marketingOptIn} onChange={(v) => update({ marketingOptIn: v })}>
          Send me news about new areas and formats.
        </Tickbox>
      </div>
    </form>
  );
}
