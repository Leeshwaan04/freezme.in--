import type { ReactNode } from "react";
import { CircleAlert } from "lucide-react";

export const inputClass =
  "block h-14 w-full border border-border-archival bg-surface px-4 text-[17px] text-ink placeholder:text-ink-muted/60 transition-colors hover:border-ink-muted focus:border-ink aria-[invalid=true]:border-terracotta-strong";

/** A labelled field with an optional hint and its first problem shown right under it. */
export function FormField({
  id,
  label,
  hint,
  error,
  children,
}: {
  id: string;
  label: ReactNode;
  hint?: ReactNode;
  error?: string | null;
  children: ReactNode;
}) {
  return (
    <div>
      <label htmlFor={id} className="block text-[15px] font-semibold text-ink">
        {label}
      </label>
      {hint && (
        <p id={`${id}-hint`} className="mt-1 text-sm leading-snug text-ink-muted">
          {hint}
        </p>
      )}
      <div className="mt-2.5">{children}</div>
      {error && <FieldError id={`${id}-error`}>{error}</FieldError>}
    </div>
  );
}

export function FieldError({ id, children }: { id: string; children: ReactNode }) {
  return (
    <p id={id} className="mt-2 flex items-start gap-1.5 text-sm font-medium text-terracotta-strong">
      <CircleAlert className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </p>
  );
}

/** aria-describedby for a FormField's input: its hint and, when shown, its error. */
export function describedBy(id: string, opts: { hint?: boolean; error?: string | null }): string | undefined {
  const ids = [opts.hint ? `${id}-hint` : null, opts.error ? `${id}-error` : null].filter(Boolean);
  return ids.length ? ids.join(" ") : undefined;
}
