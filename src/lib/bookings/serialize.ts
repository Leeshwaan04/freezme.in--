/**
 * Customers must never receive Freezme's commission or the venue's payout figures,
 * nor the partner's internal config. Everything returned to a consumer goes through here.
 */
export function toCustomerBooking<
  T extends {
    commissionInr: number;
    netPartnerPayoutInr: number;
    partner: { id: string; code: string; name: string } & Record<string, unknown>;
  },
>(booking: T): Omit<T, "partner"> & { commissionInr: 0; netPartnerPayoutInr: 0; partner: { id: string; code: string; name: string } } {
  return {
    ...booking,
    commissionInr: 0,
    netPartnerPayoutInr: 0,
    partner: { id: booking.partner.id, code: booking.partner.code, name: booking.partner.name },
  };
}
