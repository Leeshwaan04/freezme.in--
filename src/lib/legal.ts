/**
 * Business details shown on the Terms, Privacy and Refund pages. Everything except the brand and
 * the support inbox is optional and only printed when set, so the pages never show made-up details.
 */
export interface LegalDetails {
  brand: string;
  /** Registered business name, e.g. "Freezme Experiences Private Limited" */
  entityName: string | null;
  supportEmail: string;
  /** Customer support phone number, if there is one */
  supportPhone: string | null;
  /** Registered or postal address */
  address: string | null;
  /** Grievance officer's name (Consumer Protection (E-Commerce) Rules, 2020) */
  grievanceOfficer: string | null;
  grievanceEmail: string;
}

const clean = (value: string | undefined) => (value?.trim() ? value.trim() : null);

export function getLegalDetails(): LegalDetails {
  const supportEmail =
    clean(process.env.NEXT_PUBLIC_SUPPORT_EMAIL) ?? clean(process.env.FREEZME_FROM_EMAIL) ?? "concierge@freezme.in";
  return {
    brand: "Freezme",
    entityName: clean(process.env.NEXT_PUBLIC_LEGAL_ENTITY_NAME),
    supportEmail,
    supportPhone: clean(process.env.NEXT_PUBLIC_SUPPORT_PHONE),
    address: clean(process.env.NEXT_PUBLIC_BUSINESS_ADDRESS),
    grievanceOfficer: clean(process.env.NEXT_PUBLIC_GRIEVANCE_OFFICER),
    grievanceEmail: clean(process.env.NEXT_PUBLIC_GRIEVANCE_EMAIL) ?? supportEmail,
  };
}

/** Shown on all three policy pages; change it whenever their wording changes. */
export const LEGAL_LAST_UPDATED = "26 December 2026";
