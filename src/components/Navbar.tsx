"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ArrowRight, Menu, X } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const CREW_LINKS = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#safety", label: "Safety" },
  { href: "/#faq", label: "FAQ" },
  { href: "/pricing", label: "Pricing" },
];

function Wordmark() {
  return (
    <Link href="/" className="flex items-baseline gap-1.5 leading-none" aria-label="Freezme home">
      <span className="font-serif-display text-[26px] tracking-tight text-ink">FREEZME</span>
      <span className="h-1.5 w-1.5 rounded-full bg-terracotta" aria-hidden="true" />
    </Link>
  );
}

export function Navbar() {
  const pathname = usePathname();
  const { user, openAuthModal, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  // The quiz is a focused flow: just the wordmark and a way out, on the quiz's own column. It
  // scrolls away so the quiz's progress band can take the top of the screen.
  if (pathname === "/join") {
    return (
      <header className="border-b border-border-archival bg-canvas">
        <div className="mx-auto flex h-16 max-w-2xl items-center justify-between px-5 sm:px-6">
          <Wordmark />
          <Link
            href="/"
            className="inline-flex min-h-11 items-center gap-1.5 px-1 text-sm font-semibold text-ink-muted transition hover:text-ink"
          >
            <X className="h-4 w-4" aria-hidden="true" />
            Exit
          </Link>
        </div>
      </header>
    );
  }

  const firstName = user?.name.split(" ")[0] ?? "";
  const links = [
    ...CREW_LINKS,
    ...(user ? [{ href: "/my-crew", label: "My crew" }] : []),
    ...(user?.role === "ADMIN" ? [{ href: "/admin", label: "Admin" }] : []),
  ];
  const isActive = (href: string) => !href.includes("#") && (pathname === href || pathname.startsWith(`${href}/`));

  return (
    <header className="sticky top-0 z-40 border-b border-border-archival bg-canvas">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-5 sm:px-6 lg:px-8">
        <Wordmark />

        <nav aria-label="Primary navigation" className="hidden items-center gap-1 lg:flex">
          {links.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={isActive(item.href) ? "page" : undefined}
              className={`px-3 py-2 text-sm font-medium transition ${
                isActive(item.href)
                  ? "text-ink underline decoration-ink decoration-2 underline-offset-[6px]"
                  : "text-ink-muted hover:text-ink"
              }`}
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 sm:gap-3">
          <div className="hidden items-center gap-3 lg:flex">
            {user ? (
              <>
                <span className="max-w-[120px] truncate text-sm font-semibold text-ink">{firstName}</span>
                <button
                  type="button"
                  onClick={() => void logout()}
                  className="text-sm font-medium text-ink-muted underline-offset-4 transition hover:text-ink hover:underline"
                >
                  Sign out
                </button>
              </>
            ) : (
              <button
                type="button"
                onClick={openAuthModal}
                className="px-2 py-2 text-sm font-semibold text-ink underline-offset-4 transition hover:underline"
              >
                Sign in
              </button>
            )}
          </div>

          <Link
            href="/join"
            className="group inline-flex h-10 items-center gap-1.5 bg-terracotta-strong px-3.5 text-[13px] font-semibold text-white transition hover:bg-terracotta-hover sm:px-4 sm:text-sm"
          >
            Join a crew
            <ArrowRight
              className="hidden h-4 w-4 transition-transform group-hover:translate-x-0.5 sm:block"
              aria-hidden="true"
            />
          </Link>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex h-10 w-10 items-center justify-center border border-border-archival bg-surface text-ink lg:hidden"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
            aria-controls="mobile-menu"
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div id="mobile-menu" className="border-t border-border-archival bg-canvas px-5 pb-6 pt-2 lg:hidden">
          <nav aria-label="Mobile navigation">
            <ul className="divide-y divide-border-archival">
              {links.map((item) => (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    onClick={() => setMobileOpen(false)}
                    aria-current={isActive(item.href) ? "page" : undefined}
                    className="flex min-h-12 items-center justify-between font-serif-display text-2xl text-ink"
                  >
                    {item.label}
                    <ArrowRight className="h-4 w-4 text-ink-muted" aria-hidden="true" />
                  </Link>
                </li>
              ))}
            </ul>
          </nav>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-border-archival pt-4">
            {user ? (
              <>
                <span className="truncate text-sm text-ink-muted">
                  Signed in as <strong className="font-semibold text-ink">{firstName}</strong>
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    void logout();
                  }}
                  className="min-h-11 px-1 text-sm font-semibold text-ink underline underline-offset-4"
                >
                  Sign out
                </button>
              </>
            ) : (
              <>
                <span className="text-sm text-ink-muted">Already joined?</span>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    openAuthModal();
                  }}
                  className="min-h-11 border border-ink px-4 text-sm font-semibold text-ink"
                >
                  Sign in
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
