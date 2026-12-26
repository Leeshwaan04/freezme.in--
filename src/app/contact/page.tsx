import type { Metadata } from "next";
import { LegalPage } from "@/components/LegalPage";
import { getLegalDetails } from "@/lib/legal";

export const metadata: Metadata = {
  title: "Contact us",
  description: "How to reach Freezme about a crew, a seat, a payment, a refund or a safety concern.",
  alternates: { canonical: "/contact" },
};

export default function ContactPage() {
  const legal = getLegalDetails();
  const tel = legal.supportPhone?.replace(/[^\d+]/g, "");
  return (
    <LegalPage
      title="Contact us"
      kicker="Contact us"
      intro={<p>Email is the quickest way to reach us. A person reads every message.</p>}
    >
      <section>
        <h2>Crews, seats, payments and refunds</h2>
        <p>
          Email <a href={`mailto:${legal.supportEmail}`}>{legal.supportEmail}</a>. Tell us the Saturday you asked for, or
          your booking code if you have one, so we can find it quickly.
        </p>
        {legal.supportPhone && tel && (
          <p>
            Phone: <a href={`tel:${tel}`}>{legal.supportPhone}</a>
          </p>
        )}
      </section>

      <section>
        <h2>Safety</h2>
        <p>
          To report someone from your crew, email{" "}
          <a href={`mailto:${legal.supportEmail}?subject=${encodeURIComponent("Crew report")}`}>{legal.supportEmail}</a>{" "}
          with the subject &ldquo;Crew report&rdquo;. Only our team sees it, and a person reviews every report within 24
          hours. In an emergency, call 112.
        </p>
      </section>

      {(legal.entityName || legal.address) && (
        <section>
          <h2>Business details</h2>
          {legal.entityName && <p>{legal.entityName}</p>}
          {legal.address && <p>{legal.address}</p>}
        </section>
      )}
    </LegalPage>
  );
}
