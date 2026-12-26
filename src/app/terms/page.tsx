import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { getLegalDetails } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Terms of use",
  description: "The terms for joining Freezme Crews and for using Freezme to plan and book Mumbai experiences.",
  alternates: { canonical: "/terms" },
};

export default function TermsPage() {
  const legal = getLegalDetails();
  const operator = legal.entityName ? `${legal.entityName} ("${legal.brand}", "we")` : `${legal.brand} ("we")`;

  return (
    <LegalPage
      title="Terms of use"
      intro={
        <p>
          These terms apply when you join a crew, or use {legal.brand} to plan, share or book experiences in Mumbai.
          The site is run by {operator}. By creating an account, joining a crew or paying for a booking you agree to
          them.
        </p>
      }
    >
      <section>
        <h2>What Freezme does</h2>
        <p>
          We help you find and plan experiences in Mumbai (dining, shows, activities and more) and book them with the
          venues that run them. Experiences are provided by independent, verified venue partners; we take the booking
          and the payment on their behalf and pass your booking to them.
        </p>
        <p>
          Plans suggested by our planner are ideas. Before you pay, check the slot,
          date, time, guest count and price shown at checkout: that is what you are booking.
        </p>
      </section>

      <section id="crews">
        <h2>Freezme Crews</h2>
        <p>
          A crew is a small group of people, matched from their quiz answers, who meet on a Saturday at a public place
          such as a café, a comedy room, a karting track or a cinema.
        </p>
        <ul>
          <li><strong>Joining is free.</strong> {legal.brand} does not charge for a seat. At the venue, each person orders and pays for their own food, drinks or ticket, directly to the venue and under its terms.</li>
          <li>You must be 18 or older. Crews where drinks are likely are for people aged 25 and over, and the venue may ask for ID.</li>
          <li>Asking for a seat is not a confirmed place. We match crews from everyone&apos;s answers and confirm a day before; we can&apos;t promise to seat everyone who asks.</li>
          <li>Your crew sees your first name and the place you meet. We don&apos;t share your phone number or email with them.</li>
          <li>Be kind and on time. No harassment, pressure or unwanted contact, no selling or recruiting, and follow the venue&apos;s rules. You can report anyone privately; a person reviews every report within 24 hours, and we may pause an account while we look into it, or remove it.</li>
          <li>If you can&apos;t make it, tell us from your crew page so someone else gets the seat. If you miss 3 crews in 90 days without telling us, we pause your invites for 30 days.</li>
          <li>&ldquo;See again&rdquo; picks are private. We only tell two people when both picked each other.</li>
          <li>You travel to and from a crew on your own and are responsible for your own safety and belongings. The venue, not {legal.brand}, is responsible for what it serves and its premises.</li>
        </ul>
      </section>

      <section>
        <h2>Experiences booked on other sites</h2>
        <p>
          Many experiences on {legal.brand} are sold by other booking sites, such as BookMyShow, District, SortMyScene
          or MakeMyTrip, or by the venue&apos;s own website. For these we show a &ldquo;Book on &hellip;&rdquo; button
          that opens that site&apos;s listing in a new tab.
        </p>
        <ul>
          <li>You book and pay on that site, under its terms. {legal.brand} does not take your payment, issue the ticket or handle cancellations and refunds for those bookings; contact the site you booked with.</li>
          <li>Prices, dates and availability on {legal.brand} for these experiences are a guide. The price and terms shown on the other site when you pay are the ones that apply.</li>
          <li>{legal.brand} is independent and is not part of those sites. We may be paid a referral fee by some of them; it doesn&apos;t change the price you pay.</li>
          <li>Coupons, Passport points and Passport Pro benefits apply only to bookings paid on {legal.brand}.</li>
        </ul>
      </section>

      <section>
        <h2>Your account</h2>
        <ul>
          <li>You sign in with a one-time code sent to your email. Keep access to that inbox secure; anyone who can read it can sign in as you.</li>
          <li>Give your real name and an email you use. You must be 18 or older to book, or book with a parent or guardian.</li>
          <li>We may suspend accounts used for fraud, abuse of coupons or points, or reselling bookings.</li>
        </ul>
      </section>

      <section>
        <h2>Bookings and prices</h2>
        <ul>
          <li>Prices are in Indian rupees and include GST and all fees. The total shown at checkout is the amount you pay.</li>
          <li>When you start checkout we hold your seats for 10 minutes. A booking is confirmed only when we have received your payment; you then get a booking code by email and in My Bookings.</li>
          <li>When you book a whole plan, each stop is a separate booking paid for in one payment.</li>
          <li>Show your booking code at the venue. The venue&apos;s own rules (age limits, ID, dress code, arrival time, conduct) apply, and the venue may refuse entry if they are not met.</li>
          <li>
            All bookings are final sale. See the <Link href="/refund-policy">cancellation &amp; refund policy</Link> for the
            cases where we refund or rebook.
          </li>
        </ul>
      </section>

      <section>
        <h2>Payments</h2>
        <p>
          Online payments are processed by our payment partner, Dodo Payments, which acts as the merchant of record for
          the transaction; your bank or card statement may show its name. We never see or store your full card or UPI
          details.
        </p>
      </section>

      <section>
        <h2>Coupons, Passport points and Passport Pro</h2>
        <ul>
          <li>Coupons have a minimum spend and an expiry date, one coupon applies per booking, and each code can be used once per account unless it says otherwise.</li>
          <li>Passport points are rewards, not money: they cannot be exchanged for cash or transferred, and you can use them for up to 30% of a booking&apos;s subtotal.</li>
          <li>Passport Pro costs ₹299 for 90 days, waives convenience fees during that time and does not renew automatically.</li>
        </ul>
      </section>

      <section>
        <h2>Group plans and open tables</h2>
        <p>
          Anyone with the link to a group plan can see it, vote and join. The names, notes and intros you add are
          visible to them, so don&apos;t post other people&apos;s personal details or anything unlawful or abusive. We may remove
          such content.
        </p>
      </section>

      <section>
        <h2>Our responsibility</h2>
        <p>
          The venue is responsible for the experience itself. We are responsible for taking your booking and payment
          correctly and for the refunds described in our refund policy. To the extent the law allows, our liability for
          any booking is limited to the amount you paid for it. Nothing in these terms limits your rights under the
          Consumer Protection Act, 2019.
        </p>
      </section>

      <section>
        <h2>Changes and law</h2>
        <p>
          We may update these terms; the date at the top shows the latest version, and bookings already made keep the
          terms in force when you paid. These terms are governed by the laws of India, and courts in Mumbai have
          jurisdiction.
        </p>
      </section>
    </LegalPage>
  );
}
