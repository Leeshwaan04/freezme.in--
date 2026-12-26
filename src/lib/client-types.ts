import type { ExternalListing } from "@/lib/partners/external-listings";
export interface PreferenceProfile {
  id: string;
  userId: string;
  preferredMoods: string[];
  preferredCategories: string[];
  preferredNeighborhoods: string[];
  minBudgetInr: number;
  maxBudgetInr: number;
  preferredRadiusKm: number;
  typicalGroupSize: number;
  tasteSignals?: Record<string, unknown>;
  updatedAt?: string;
}

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  role: "CONSUMER" | "PARTNER" | "ADMIN";
  partnerId?: string | null;
  partnerName?: string | null;
  passportBalance: number;
  passportProActive?: boolean;
  passportProExpiresAt?: string | null;
  preferenceProfile: PreferenceProfile | null;
}

export interface DiscoveredExperience {
  id: string;
  freezmeId: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: "MOVIES" | "EVENTS" | "DINING" | "SPORTS" | "STAYS" | "ACTIVITIES";
  subcategory: string;
  moodTags: string[];
  vibeKeywords: string[];
  city: string;
  neighborhood: string;
  address: string;
  latitude: number;
  longitude: number;
  distanceKm: number;
  imageUrl: string;
  durationMinutes: number;
  indicativePriceInr: number;
  priceTier: string;
  minGroupSize: number;
  maxGroupSize: number;
  bookingMethod: string;
  cancellationPolicy: string;
  rating: number;
  reviewCount: number;
  isFeatured: boolean;
  supplierCount: number;
  supplierNames: string[];
  lowestLivePriceInr: number | null;
  hasLiveInventory: boolean;
  nextSlotLabel: string | null;
  personalizationScore: number;
  personalizationReason: string | null;
  catalogUpdatedAt: string;
  externalListings: ExternalListing[];
}

export interface ComparedOffer {
  slotId: string;
  partnerId: string;
  partnerCode: string;
  supplierDisplayName: string;
  adapterType: string;
  slotLabel: string;
  startsAt: string;
  basePriceInr: number;
  convenienceFeeInr: number;
  offerLabel?: string;
  discountInr: number;
  finalPriceInr: number;
  availableUnits: number;
  seatSummary?: string;
  bookingChannel: string;
  affiliateUrl?: string;
  supportsUnifiedCheckout: boolean;
  lastSyncedAt: string;
  isLiveConfirmed: boolean;
}

export interface ExperienceSummary {
  id: string;
  freezmeId: string;
  slug: string;
  title: string;
  subtitle: string;
  description: string;
  category: string;
  subcategory: string;
  moodTags: string[];
  neighborhood: string;
  address: string;
  imageUrl: string;
  durationMinutes: number;
  indicativePriceInr: number;
  cancellationPolicy: string;
  refundableUntilHours: number;
  rating: number;
  reviewCount: number;
  /** Real listings on other booking sites (see lib/partners/external-listings) */
  externalListings?: ExternalListing[];
}

export interface ExperienceGraphEdgeData {
  id: string;
  relationType: "PAIRS_BEFORE" | "PAIRS_AFTER" | "SIMILAR_VIBE" | "SAME_NEIGHBORHOOD";
  weight: number;
  reason: string;
  toExperience: ExperienceSummary;
}

export interface ExperienceDetailResponse {
  experience: ExperienceSummary & {
    primaryPartner: { id: string; code: string; name: string; adapterType: string };
    outgoingEdges: ExperienceGraphEdgeData[];
  };
  liveOffers: ComparedOffer[];
  fromCache: boolean;
  checkedAt: string;
}

export interface ItineraryStopData {
  id: string;
  stepOrder: number;
  timeLabel: string;
  roleLabel: string;
  experienceId: string;
  slotId: string | null;
  estimatedCostInr: number;
  rationale: string;
  experience: ExperienceSummary;
  slot?: {
    id: string;
    slotLabel: string;
    supplierDisplayName: string;
    finalPriceInr: number;
    availableUnits: number;
  } | null;
}

export interface ItineraryData {
  id: string;
  title: string;
  prompt: string;
  city: string;
  mood: string | null;
  partySize: number;
  budgetInr: number;
  estimatedTotalInr: number;
  llmProvider: string;
  isLiveVerified: boolean;
  summary: string;
  stops: ItineraryStopData[];
  createdAt: string;
}

export interface GroupPlanVoteData {
  id: string;
  groupPlanItemId: string;
  voterName: string;
  voterKey: string;
  sentiment: "UP" | "LOVE" | "VETO";
  comment: string | null;
  createdAt: string;
}

export interface GroupPlanItemData {
  id: string;
  groupPlanId: string;
  experienceId: string;
  timeSlotLabel: string;
  notes: string | null;
  addedBy: string;
  experience: ExperienceSummary;
  votes: GroupPlanVoteData[];
}

export interface GroupPlanParticipantData {
  id: string;
  groupPlanId: string;
  guestName: string;
  guestKey: string;
  guestEmail?: string | null;
  introNote: string | null;
  seatsReserved: number;
  createdAt: string;
}

export interface GroupPlanData {
  id: string;
  slug: string;
  title: string;
  city: string;
  neighborhood?: string | null;
  targetDateLabel: string;
  budgetPerPersonInr: number;
  partySize: number;
  isOpenMeetup?: boolean;
  meetupVibe?: string | null;
  meetingPointNote?: string | null;
  creatorName: string;
  itineraryId: string | null;
  status: "VOTING" | "LOCKED" | "BOOKED";
  items: GroupPlanItemData[];
  participants?: GroupPlanParticipantData[];
  createdAt: string;
}

export interface BookingRecord {
  id: string;
  freezmeBookingCode: string;
  idempotencyKey: string;
  experienceId: string;
  slotId: string | null;
  partnerId: string;
  partnerBookingRef: string | null;
  status:
    | "INITIATED"
    | "HOLD_RESERVED"
    | "PAYMENT_AUTHORIZED"
    | "CONFIRMED"
    | "CANCELLED"
    | "REFUNDED"
    | "EXPIRED"
    | "FAILED";
  quantity: number;
  unitPriceInr: number;
  convenienceFeeInr: number;
  discountInr: number;
  passportPointsRedeemed: number;
  passportDiscountInr: number;
  totalPaidInr: number;
  commissionInr: number;
  netPartnerPayoutInr: number;
  holdExpiresAt: string;
  confirmedAt: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  guestNotes: string | null;
  createdAt: string;
  experience: ExperienceSummary;
  slot: {
    id: string;
    slotLabel: string;
    supplierDisplayName: string;
    seatSummary: string | null;
  } | null;
  partner: {
    id: string;
    code: string;
    name: string;
  };
  payments: Array<{
    id: string;
    gateway: string;
    gatewayOrderId: string;
    gatewayPaymentId: string | null;
    amountInr: number;
    status: string;
    createdAt: string;
  }>;
  refunds?: Array<{
    id: string;
    amountInr: number;
    status: string;
    reason: string;
    processedAt: string | null;
    createdAt: string;
  }>;
}

export interface PassportLedgerEntry {
  id: string;
  bookingId: string | null;
  pointsDelta: number;
  type: "EARN" | "REDEEM" | "BONUS";
  category: string;
  description: string;
  createdAt: string;
}

export interface PassportResponse {
  authenticated: boolean;
  balance: number;
  tier?: "Passport Pro" | "Explorer" | "Insider" | "Curator";
  passportProActive?: boolean;
  passportProExpiresAt?: string | null;
  ledger: PassportLedgerEntry[];
  preferenceProfile: PreferenceProfile | null;
}

export interface BusinessSlotData {
  id: string;
  slotLabel: string;
  supplierDisplayName: string;
  supplierProductRef: string;
  basePriceInr: number;
  convenienceFeeInr: number;
  offerLabel: string | null;
  finalPriceInr: number;
  availableUnits: number;
  seatSummary: string | null;
  bookingChannel: string;
  startsAt: string;
  expiresAt: string;
}

export interface BusinessInventoryResponse {
  partner: {
    id: string;
    code: string;
    name: string;
    commissionBps: number;
    status: string;
  } | null;
  experiences: Array<
    ExperienceSummary & {
      liveSlots: BusinessSlotData[];
    }
  >;
  bookings: Array<
    BookingRecord & {
      user: { name: string; email: string };
    }
  >;
  stats: {
    listingCount: number;
    activeSlots: number;
    confirmedCount: number;
    grossSalesInr: number;
    totalCommissionInr: number;
    netPayoutInr: number;
  } | null;
}

export interface AdminPartnerItem {
  id: string;
  code: string;
  name: string;
  adapterType: "DIRECT_MERCHANT" | "AUTHORIZED_API" | "AFFILIATE" | "MANUAL_FEED";
  supplyStage: "STAGE_1_DIRECT" | "STAGE_2_AFFILIATE" | "STAGE_3_ENTERPRISE";
  status: "ACTIVE" | "DEGRADED" | "PAUSED";
  supportsSearch: boolean;
  supportsAvailability: boolean;
  supportsPricing: boolean;
  supportsCreateBooking: boolean;
  supportsCancelBooking: boolean;
  commissionBps: number;
  avgLatencyMs: number;
  lastHealthCheckAt: string;
  _count: {
    catalogExperiences: number;
    liveSlots: number;
    bookings: number;
  };
}

export interface AdminCouponItem {
  id: string;
  code: string;
  title: string;
  discountType: string;
  discountValue: number;
  maxDiscountInr: number;
  minSpendInr: number;
  isActive: boolean;
  expiresAt: string;
}

export interface AdminOverviewResponse {
  partners: AdminPartnerItem[];
  tiers: {
    catalogCount: number;
    liveSlotCount: number;
    transactionCount: number;
  };
  validationMetrics: {
    waitlistCount: number;
    merchantLeadCount?: number;
    itineraryCount: number;
    groupPlanCount: number;
    searchLogCount: number;
    gmvInr: number;
    commissionInr: number;
  };
  recentBookings: Array<{
    id: string;
    freezmeBookingCode: string;
    status: string;
    quantity: number;
    totalPaidInr: number;
    commissionInr: number;
    createdAt: string;
    experience: { title: string; freezmeId: string };
    partner: { name: string };
  }>;
  coupons: AdminCouponItem[];
  recentSearches: Array<{
    id: string;
    queryText: string;
    moodFilter: string | null;
    maxBudgetInr: number | null;
    radiusKm: number | null;
    resultCount: number;
    source: string;
    createdAt: string;
  }>;
  analyticsFunnel?: Record<string, number>;
}

export function formatInr(amount: number): string {
  return `₹${Math.round(amount).toLocaleString("en-IN")}`;
}
