import Link from "next/link";
import type { ReactNode } from "react";
import { getLegalDetails, LEGAL_LAST_UPDATED } from "@/lib/legal";

const POLICIES = [
  { href: "/about", label: "About us" },
  { href: "/pricing", label: "Pricing" },
  { href: "/contact", label: "Contact us" },
  { href: "/terms", label: "Terms of use" },
  { href: "/privacy", label: "Privacy policy" },
  { href: "/refund-policy", label: "Cancellation & refund policy" },
];

/** Shared frame for the policy and company pages: title, date, the text, and who to contact. */
export function LegalPage({
  title,
  intro,
  children,
  kicker,
}: {
  title: string;
  intro: ReactNode;
  children: ReactNode;
  /** Line above the title; defaults to "Freezme policies · Last updated …". */
  kicker?: string;
}) {
  const legal = getLegalDetails();
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 lg:px-8">
      <p className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-[#D94E28]">
        {kicker ?? `${legal.brand} policies \u00b7 Last updated ${LEGAL_LAST_UPDATED}`}
      </p>
      <h1 className="font-serif-display mt-2 text-4xl leading-tight text-[#141312] sm:text-5xl">{title}</h1>
      <div className="mt-4 text-base leading-relaxed text-[#5A544C]">{intro}</div>

      <div className="legal-copy mt-8 space-y-8 text-sm leading-relaxed text-[#3A352F] [&_h2]:font-serif-display [&_h2]:text-2xl [&_h2]:text-[#141312] [&_li]:ml-5 [&_li]:list-disc [&_li]:mt-1.5 [&_p]:mt-2 [&_a]:font-semibold [&_a]:text-[#D94E28] [&_a:hover]:underline">
        {children}

        <section>
          <h2>Contact and grievances</h2>
          <p>
            Questions, complaints or requests about your bookings or your data: email{" "}
            <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a> with your booking code if you have one
            {legal.supportPhone ? (
              <>
                , or call <a href={`tel:${legal.supportPhone.replace(/[^\d+]/g, "")}`}>{legal.supportPhone}</a>
              </>
            ) : null}
            . We acknowledge complaints within 48 hours and aim to resolve them within 30 days.
          </p>
          <p>
            Grievance officer{legal.grievanceOfficer ? `: ${legal.grievanceOfficer}` : ""},{" "}
            <a href={`mailto:${legal.grievanceEmail}`}>{legal.grievanceEmail}</a>.
          </p>
          {(legal.entityName || legal.address) && (
            <p>
              {legal.entityName ?? legal.brand}
              {legal.address ? `, ${legal.address}` : ""}
            </p>
          )}
        </section>
      </div>

      <nav aria-label="More policies" className="mt-12 flex flex-wrap gap-x-5 gap-y-2 border-t border-[#E5DDD0] pt-5 text-xs">
        {POLICIES.map((p) => (
          <Link key={p.href} href={p.href} className="font-semibold text-[#5A544C] hover:text-[#D94E28]">
            {p.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
