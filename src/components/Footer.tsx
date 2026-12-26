import Link from "next/link";

const COLUMNS = [
  {
    title: "Crews",
    links: [
      { href: "/#how-it-works", label: "How it works" },
      { href: "/#safety", label: "Safety" },
      { href: "/#faq", label: "FAQ" },
      { href: "/pricing", label: "Pricing" },
      { href: "/join", label: "Join a crew" },
      { href: "/my-crew", label: "My crew" },
    ],
  },
  {
    title: "More from Freezme",
    links: [
      { href: "/explore", label: "Plan an evening" },
      { href: "/itineraries", label: "Ready-made plans" },
      { href: "/mumbai", label: "Mumbai guides" },
    ],
  },
  {
    title: "Venues",
    links: [{ href: "/business", label: "Host crews at your venue" }],
  },
];

export function Footer() {
  return (
    <footer className="mt-24 border-t border-border-archival bg-sand/60">
      <div className="mx-auto max-w-7xl px-5 py-14 sm:px-6 lg:px-8">
        <div className="grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-12">
          <div className="col-span-2 space-y-3 lg:col-span-5">
            <div className="flex items-baseline gap-1.5">
              <span className="font-serif-display text-4xl leading-none text-ink">FREEZME</span>
              <span className="h-1.5 w-1.5 rounded-full bg-terracotta" aria-hidden="true" />
            </div>
            <p className="max-w-xs font-serif-display text-2xl leading-snug text-ink-muted">
              Saturdays with new people. Made in Mumbai.
            </p>
          </div>

          {COLUMNS.map((col) => (
            <div key={col.title} className={col.title === "Venues" ? "lg:col-span-3" : "lg:col-span-2"}>
              <h2 className="font-mono-data text-[11px] uppercase tracking-[0.16em] text-ink-muted">{col.title}</h2>
              <ul className="mt-3 space-y-2 text-sm font-medium text-ink">
                {col.links.map((link) => (
                  <li key={link.href}>
                    <Link href={link.href} className="underline-offset-4 transition hover:underline">
                      {link.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col justify-between gap-3 border-t border-border-archival pt-6 text-xs text-ink-muted sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Freezme</p>
          <nav aria-label="Policies" className="flex flex-wrap gap-x-4 gap-y-1.5">
            <Link href="/about" className="underline-offset-4 transition hover:underline">
              About us
            </Link>
            <Link href="/terms" className="underline-offset-4 transition hover:underline">
              Terms
            </Link>
            <Link href="/privacy" className="underline-offset-4 transition hover:underline">
              Privacy
            </Link>
            <Link href="/refund-policy" className="underline-offset-4 transition hover:underline">
              Cancellation &amp; refunds
            </Link>
            <Link href="/contact" className="underline-offset-4 transition hover:underline">
              Contact us
            </Link>
          </nav>
        </div>
      </div>
    </footer>
  );
}
