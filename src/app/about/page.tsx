import type { Metadata } from "next";
import Link from "next/link";
import { LegalPage } from "@/components/LegalPage";
import { CREW_SEAT_PRICE_LABEL } from "@/lib/crews/pricing";
import { getLegalDetails } from "@/lib/legal";

export const metadata: Metadata = {
  title: "About us",
  description:
    "Freezme organises small-group outings in Mumbai: six people, grouped by a short quiz, spend a Saturday at a café, a comedy show, a karting track or a film.",
  alternates: { canonical: "/about" },
};

export default function AboutPage() {
  const legal = getLegalDetails();
  return (
    <LegalPage
      title="About Freezme"
      kicker="About us"
      intro={
        <p>
          {legal.brand} organises small-group outings in Mumbai for people who want to make new friends. Six people,
          grouped by a short quiz, spend a Saturday together at a public place: a café, a comedy show, a karting track
          or a film.
        </p>
      }
    >
      <section>
        <h2>How a Freezme Saturday works</h2>
        <ul>
          <li>You answer seven quick questions about how you like to spend a Saturday, and pick the areas you can get to.</li>
          <li>You pick a Saturday, or join the invite list for your areas.</li>
          <li>If you picked a Saturday, you pay for your seat ({CREW_SEAT_PRICE_LABEL}, all taxes included) on the last step. It&apos;s confirmed as soon as the payment goes through.</li>
          <li>We put crews of six together from everyone&apos;s answers, and a person checks every table.</li>
          <li>A day before, your crew&apos;s first names and the place arrive on WhatsApp and email.</li>
          <li>On the day, you meet at the venue. Everyone pays the venue for what they order.</li>
          <li>Afterwards, if most of the crew would like to meet again, we offer the whole group another Saturday.</li>
        </ul>
        <p>
          See <Link href="/pricing">pricing</Link> for what a seat includes, and the{" "}
          <Link href="/refund-policy">refund policy</Link> for when it&apos;s refunded.
        </p>
      </section>

      <section>
        <h2>Group outings, not dating</h2>
        <p>
          {legal.brand} is not a dating or matchmaking service. Every crew is a group of six, and we never arrange
          one-to-one meetings. There are no member profiles, photos, browsing or private chat between members, and we
          never share anyone&apos;s phone number or email with their crew.
        </p>
      </section>

      <section>
        <h2>Where crews meet</h2>
        <p>
          In Mumbai, starting in Bandra&ndash;Khar, at public cafés, comedy rooms, karting tracks and cinemas. Never
          anyone&apos;s home. Every crew is 18+, and 25+ where drinks are likely.
        </p>
      </section>

      <section>
        <h2>Also on Freezme</h2>
        <p>
          Our <Link href="/explore">evening planner</Link> and <Link href="/mumbai">Mumbai guides</Link> suggest things
          to do in the city. Where an experience is sold on another site, we link to its listing there and you book with
          that site.
        </p>
      </section>

      {legal.entityName && (
        <section>
          <h2>Who runs Freezme</h2>
          <p>
            freezme.in is run by {legal.entityName}
            {legal.address ? `, ${legal.address}` : ""}.
          </p>
        </section>
      )}
    </LegalPage>
  );
}
