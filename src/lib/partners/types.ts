export type PartnerCapability =
  | "search"
  | "availability"
  | "pricing"
  | "createBooking"
  | "getBookingStatus"
  | "cancelBooking";

export interface SearchQuery {
  text?: string;
  city?: string;
  neighborhood?: string;
  category?: string;
  mood?: string;
  maxPriceInr?: number;
  partySize?: number;
  latitude?: number;
  longitude?: number;
  radiusKm?: number;
}

export interface ExperienceOfferSummary {
  experienceId: string;
  freezmeId: string;
  title: string;
  category: string;
  partnerCode: string;
  supplierDisplayName: string;
  indicativePriceInr: number;
  nextSlotLabel?: string;
}

export interface AvailabilitySlot {
  slotId: string;
  partnerCode: string;
  supplierDisplayName: string;
  supplierProductRef: string;
  slotLabel: string;
  startsAt: string;
  endsAt: string;
  availableUnits: number;
  seatSummary?: string;
  bookingChannel: "UNIFIED_API" | "DIRECT_MERCHANT" | "AFFILIATE_LINK";
  affiliateUrl?: string;
  lastSyncedAt: string;
  expiresAt: string;
  isStale: boolean;
}

export interface PricingQuote {
  slotId: string;
  partnerCode: string;
  supplierDisplayName: string;
  basePriceInr: number;
  convenienceFeeInr: number;
  offerLabel?: string;
  discountInr: number;
  finalPriceInr: number;
  currency: "INR";
  quotedAt: string;
  isLiveConfirmed: boolean;
}

export interface AvailabilityResponse {
  experienceId: string;
  partnerCode: string;
  supplierDisplayName: string;
  slots: AvailabilitySlot[];
  fetchedAt: string;
  latencyMs: number;
}

export interface PricingResponse {
  experienceId: string;
  partnerCode: string;
  supplierDisplayName: string;
  quotes: PricingQuote[];
  fetchedAt: string;
}

export interface PartnerBookingRequest {
  idempotencyKey: string;
  freezmeBookingCode: string;
  experienceId: string;
  slotId: string;
  quantity: number;
  customerName: string;
  customerEmail: string;
  guestNotes?: string;
}

export interface PartnerBookingConfirmation {
  partnerCode: string;
  partnerBookingRef: string;
  status: "CONFIRMED" | "PENDING" | "REDIRECT_REQUIRED";
  confirmedAt: string;
  redirectUrl?: string;
  message: string;
}

export interface PartnerBookingStatus {
  partnerCode: string;
  partnerBookingRef: string;
  status: "CONFIRMED" | "PENDING" | "CANCELLED" | "REFUNDED";
  updatedAt: string;
}

export interface PartnerCancellationRequest {
  partnerBookingRef: string;
  reason: string;
}

export interface PartnerCancellationResponse {
  partnerCode: string;
  partnerBookingRef: string;
  cancelled: boolean;
  refundEligibleInr: number;
  message: string;
}

/**
 * Core Freezme Connect interface implemented by every supply adapter
 * (Direct Merchant DB, Authorized API, Affiliate, or Manual Feed).
 * Optional booking methods allow graceful capability degradation.
 */
export interface MarketplacePartner {
  readonly code: string;
  readonly name: string;
  readonly adapterType: "DIRECT_MERCHANT" | "AUTHORIZED_API" | "AFFILIATE" | "MANUAL_FEED";
  readonly capabilities: PartnerCapability[];

  searchExperiences(query: SearchQuery): Promise<ExperienceOfferSummary[]>;
  getAvailability(experienceId: string): Promise<AvailabilityResponse>;
  getPricing(experienceId: string): Promise<PricingResponse>;
  createBooking?(request: PartnerBookingRequest): Promise<PartnerBookingConfirmation>;
  getBookingStatus?(partnerBookingRef: string): Promise<PartnerBookingStatus>;
  cancelBooking?(request: PartnerCancellationRequest): Promise<PartnerCancellationResponse>;
}
