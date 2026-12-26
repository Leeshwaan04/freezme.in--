import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getLegalDetails } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Privacy policy",
  description: "What Freezme collects when you join a crew, plan or book, why, who we share it with, and your choices.",
  alternates: { canonical: "/privacy" },
};

export default function PrivacyPage() {
  const legal = getLegalDetails();
  return (
    <LegalPage
      title="Privacy policy"
      intro={
        <p>
          This explains what {legal.brand} collects when you join a crew, plan or book with us, why we need it, who we
          share it with, and how to see, correct or delete it. We process personal data under India&apos;s Digital Personal Data Protection
          Act, 2023.
        </p>
      }
    >
      <section>
        <h2>What we collect</h2>
        <ul>
          <li><strong>Account:</strong> your email address and name, and a record of when you signed in.</li>
          <li><strong>Freezme Crews:</strong> your first name, birth year, gender if you give it, WhatsApp number, the areas and plans you pick, your quiz answers, a friend&apos;s email if you give one, the Saturdays you ask for, whether you paid and came, whether you&apos;d like a crew reunion, and any safety report you make or that is made about you.</li>
          <li><strong>Bookings:</strong> what you booked, when, for how many guests, any notes you add, coupons or points used, and the amount paid.</li>
          <li><strong>Payments:</strong> the payment status and reference from our payment partner. We don&apos;t receive your full card or UPI details.</li>
          <li><strong>Plans:</strong> the requests you type into the planner and the plans we build from them, and the names, votes and notes you add to group plans.</li>
          <li><strong>Taste profile:</strong> the preferences you save in Passport, used to order what you see.</li>
          <li><strong>Email list:</strong> your name, email and area if you ask us for the weekend dispatch or the ₹200 code.</li>
          <li><strong>Usage:</strong> which pages and steps are used (for example, a checkout started or completed, or a &ldquo;Book on &hellip;&rdquo; link clicked), to fix problems and improve the site. Our site analytics is cookie-free.</li>
        </ul>
      </section>

      <section>
        <h2>Why we use it</h2>
        <ul>
          <li>To put crews together: we group people by their answers, areas and age group using fixed rules (no AI), and a person checks every table before it is confirmed. Gender is optional and used for one safety rule only: a woman is never the only woman at a table.</li>
          <li>To send crew details (first names, the place and time) on WhatsApp and email, and to keep crews safe: checking age rules, following up on reports and pausing accounts that break the crew rules.</li>
          <li>A friend&apos;s email is used only to seat you together if they join too. We don&apos;t email them.</li>
          <li>To sign you in, hold seats, take payment, confirm your booking and send your booking code.</li>
          <li>To pass your booking to the venue so they can let you in.</li>
          <li>To build plans from your requests and suggest experiences you&apos;re likely to enjoy.</li>
          <li>To send the emails you asked for. You can stop marketing emails at any time by writing to us.</li>
          <li>To prevent fraud and misuse, and to keep records the law requires (for example, tax records of payments).</li>
        </ul>
      </section>

      <section>
        <h2>Who we share it with</h2>
        <ul>
          <li><strong>Your crew:</strong> your first name, and that you&apos;re coming. Never your phone number, email, birth year or quiz answers.</li>
          <li><strong>WhatsApp (Meta):</strong> your number and the messages we send you about your crew, when we contact you there.</li>
          <li><strong>The venue you booked:</strong> your name, booking code, guest count, slot and any notes, so they can honour the booking.</li>
          <li><strong>Our payment partners:</strong> your name, email and the amount, to process a payment. Bookings paid at checkout go through Dodo Payments; crew seat payment links come from our payment gateway, which handles your card or UPI details.</li>
          <li><strong>Our email provider:</strong> your email address, to send sign-in codes, booking confirmations and emails you asked for.</li>
          <li><strong>Hosting and database providers</strong> that run the site on our behalf, and authorities where the law requires it.</li>
        </ul>
        <p>
          When you follow a &ldquo;Book on &hellip;&rdquo; link to another booking site, we don&apos;t send it your
          name or email. What you give that site is covered by its own privacy policy.
        </p>
        <p>We don&apos;t sell your personal data.</p>
      </section>

      <section>
        <h2>Cookies</h2>
        <p>
          We use a sign-in cookie to keep you signed in and a cookie that remembers which group plans you created, so
          only you can lock them. We don&apos;t use advertising cookies.
        </p>
      </section>

      <section>
        <h2>How long we keep it</h2>
        <p>
          Booking and payment records are kept for as long as tax and accounting law requires (generally 8 years).
          Other account data, including your crew answers, is kept while your account is active and deleted or
          anonymised within 90 days of a deletion request, except where we must keep it. Safety reports are kept for up
          to 2 years after the report, so that a removed account can&apos;t simply rejoin.
        </p>
      </section>

      <section>
        <h2>Your choices and rights</h2>
        <p>
          You can ask to see the data we hold about you, correct it, delete your account, or withdraw consent to
          marketing emails. Email <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a> from the address on
          your account. If you&apos;re not satisfied with our answer, you can contact our grievance officer below and,
          under the DPDP Act, the Data Protection Board of India.
        </p>
      </section>
    </LegalPage>
  );
}
