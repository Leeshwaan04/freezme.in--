import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { CREW_REFUND_CUTOFF_HOURS, CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";

export const metadata: Metadata = {
  title: "Pricing",
  description: `A Freezme crew seat is ${CREW_SEAT_PRICE_LABEL}, including all taxes. The quiz and the invite list are free.`,
  alternates: { canonical: "/pricing" },
};

export default function PricingPage() {
  return (
    <LegalPage
      title="Pricing"
      kicker="Pricing"
      intro={<p>One price for a seat at a Saturday crew. No membership and no subscription.</p>}
    >
      <section>
        <h2>Freezme Crews</h2>
        <table className="mt-3 w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-[#141312]">
              <th scope="col" className="py-2 pr-4 font-semibold text-[#141312]">
                What
              </th>
              <th scope="col" className="py-2 text-right font-semibold text-[#141312]">
                Price
              </th>
            </tr>
          </thead>
          <tbody>
            <tr className="border-b border-[#E5DDD0]">
              <td className="py-3 pr-4">The 2-minute quiz and the invite list for your areas</td>
              <td className="py-3 text-right font-semibold text-[#141312]">Free</td>
            </tr>
            <tr className="border-b border-[#E5DDD0]">
              <td className="py-3 pr-4">A seat at one Saturday crew of six</td>
              <td className="py-3 text-right font-semibold text-[#141312]">
                {CREW_SEAT_PRICE_LABEL}
                <span className="block text-xs font-normal text-[#5A544C]">all taxes included</span>
              </td>
            </tr>
          </tbody>
        </table>
      </section>

      <section>
        <h2>What a seat includes</h2>
        <ul>
          <li>Your place in a crew of six, put together from everyone&apos;s quiz answers.</li>
          <li>The reservation at the venue, and a person checking every table before it&apos;s confirmed.</li>
          <li>Your crew&apos;s first names, the place and the time, sent on WhatsApp and email a day before.</li>
        </ul>
      </section>

      <section>
        <h2>What you pay the venue</h2>
        <p>
          Whatever you order or use on the day &mdash; food, drinks, a show or film ticket, karting laps &mdash; is paid
          directly to the venue, at its prices.
        </p>
      </section>

      <section>
        <h2>How you pay</h2>
        <p>
          You pay for your seat on the last step of signing up, on the secure checkout of our payment partner, Dodo
          Payments. We hold the seat for you while you pay, and it&apos;s confirmed as soon as the payment goes through.
          Joining the list for the next Saturday is free; you pay when you pick one. Prices are in Indian rupees.
        </p>
      </section>

      <section>
        <h2>Refunds</h2>
        <p>
          Full refund if we can&apos;t place you in a crew, if we cancel or move the Saturday, or if you cancel from your
          crew page at least {CREW_REFUND_CUTOFF_HOURS} hours before it starts. After that, the seat can&apos;t be
          refunded. Our team approves each refund, then it goes back to the account you paid from. Details are in the{" "}
          <Link href="/refund-policy">cancellation &amp; refund policy</Link>.
        </p>
      </section>

      <section>
        <h2>Other things on Freezme</h2>
        <p>
          Experiences sold on other booking sites are paid on those sites, at their prices. Experience bookings paid on
          Freezme show their full price, including taxes and fees, before you pay.
        </p>
      </section>
    </LegalPage>
  );
}
