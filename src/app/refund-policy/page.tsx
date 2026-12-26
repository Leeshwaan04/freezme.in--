import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getLegalDetails } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Cancellation & refund policy",
  description: "Freezme bookings are final sale. Here is when we refund or rebook, and how to ask.",
  alternates: { canonical: "/refund-policy" },
};

export default function RefundPolicyPage() {
  const legal = getLegalDetails();
  return (
    <LegalPage
      title="Cancellation & refund policy"
      intro={
        <p>
          Freezme bookings are final sale: venues hold your seats the moment you pay, so you can&apos;t cancel or get a
          refund because your plans changed. If something goes wrong on our side or the venue&apos;s, you are covered as
          described below.
        </p>
      }
    >
      <section>
        <h2>Freezme Crews</h2>
        <p>
          Joining a crew is free, so there is nothing to refund. What you order at the venue is paid to the venue, and
          its own terms apply. If you can&apos;t make it, tell us from your crew page so someone else can have the seat.
        </p>
      </section>

      <section>
        <h2>Bookings made on other sites</h2>
        <p>
          This policy covers bookings you pay for on Freezme. If you followed a &ldquo;Book on &hellip;&rdquo; link and
          booked on another site (such as BookMyShow, District, SortMyScene, MakeMyTrip or the venue&apos;s website),
          that site&apos;s cancellation and refund terms apply and refunds are handled by them.
        </p>
      </section>

      <section>
        <h2>Before you pay</h2>
        <ul>
          <li>Your seats are held for 10 minutes while you pay. Close checkout or let the hold run out and nothing is charged.</li>
          <li>Check the slot, date, time and number of guests at checkout. The total shown includes GST and all fees.</li>
        </ul>
      </section>

      <section>
        <h2>When you get a full refund or a new slot</h2>
        <ul>
          <li>The venue cancels, reschedules, or can&apos;t honour your booking: you choose another available slot or a full refund.</li>
          <li>Your payment arrived after your hold expired and the seats had gone: we contact you to offer another slot or a full refund.</li>
          <li>You were charged twice for the same booking, or more than the total shown at checkout: we refund the extra amount.</li>
        </ul>
        <p>
          Refunds go back to the original payment method. We start them within 2 working days of agreeing them; banks
          and UPI apps usually take 5–7 working days to show the money.
        </p>
      </section>

      <section>
        <h2>When there is no refund</h2>
        <ul>
          <li>You change your mind, can&apos;t make it, or arrive late.</li>
          <li>The venue refuses entry because its stated rules (age, ID, dress code, conduct) weren&apos;t met.</li>
          <li>Coupons and Passport points used on a booking are not returned as cash.</li>
        </ul>
      </section>

      <section>
        <h2>How to ask</h2>
        <p>
          Email <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a> with your booking code (it starts with
          FRZ-BK) and what happened. Passport Pro (₹299 for 90 days) is also final once activated, except for duplicate
          or incorrect charges.
        </p>
      </section>
    </LegalPage>
  );
}
