/**
 * What a crew seat costs and when it can be refunded. Browser-safe: the home page, the join flow,
 * the pricing page and the legal pages all read these, so the price is stated in one place.
 */

/** Price of one seat at one Saturday crew, in rupees, including all taxes. */
export const CREW_SEAT_PRICE_INR = 1499;

/** "₹1,499" */
export const CREW_SEAT_PRICE_LABEL = `\u20b9${CREW_SEAT_PRICE_INR.toLocaleString("en-IN")}`;

/** Cancel at least this long before a Saturday starts and the seat is refunded in full. */
export const CREW_REFUND_CUTOFF_HOURS = 48;
