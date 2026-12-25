"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Menu, X, Award, LogOut, UserCircle2, MapPin } from "lucide-react";
import { useAuth } from "@/components/AuthProvider";

const BASE_NAV_ITEMS = [
  { href: "/", label: "Discover" },
  { href: "/itineraries", label: "Itineraries" },
  { href: "/plans", label: "Group Plans" },
  { href: "/bookings", label: "Bookings" },
  { href: "/passport", label: "Passport" },
];

export function Navbar() {
  const pathname = usePathname();
  const { user, openAuthModal, logout } = useAuth();
  const [mobileOpen, setMobileOpen] = useState(false);

  const NAV_ITEMS = [
    ...BASE_NAV_ITEMS,
    ...(user?.role === "PARTNER" || user?.role === "ADMIN"
      ? [{ href: "/business", label: "Venue Portal" }]
      : [{ href: "/business", label: "List Your Venue" }]),
    ...(user?.role === "ADMIN" ? [{ href: "/admin", label: "Admin" }] : []),
  ];

  useEffect(() => {
    if (!mobileOpen) return;
    function onKeyDown(e: KeyboardEvent) {
      if (e.key === "Escape") setMobileOpen(false);
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileOpen]);

  const isActive = (href: string) => {
    if (href === "/") return pathname === "/";
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#E5DDD0] bg-[#FAF7F2]/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-3 px-4 py-2.5 sm:px-6 lg:px-8">
        {/* Wordmark + City */}
        <div className="flex items-center gap-3 min-w-0 shrink-0">
          <Link href="/" className="group flex flex-col leading-none shrink-0">
            <span className="flex items-baseline gap-1.5">
              <span className="font-serif-display text-2xl sm:text-[26px] tracking-tight text-[#141312]">
                FREEZME
              </span>
              <span className="h-1.5 w-1.5 rounded-full bg-[#D94E28]" aria-hidden="true" />
            </span>
            <span className="hidden sm:block text-[9px] font-medium uppercase tracking-[0.15em] text-[#5A544C] whitespace-nowrap">
              Your life. More experiences.
            </span>
          </Link>

          <span className="hidden xl:inline-flex items-center gap-1.5 border border-[#E5DDD0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#5A544C] whitespace-nowrap shrink-0">
            <MapPin className="h-3 w-3 text-[#D94E28]" />
            <span>Mumbai</span>
            <span className="font-mono-data text-[10px] text-[#236B4E]">● LIVE</span>
          </span>
        </div>

        {/* Desktop Nav */}
        <nav aria-label="Primary navigation" className="hidden lg:flex items-center gap-0.5 shrink-0">
          {NAV_ITEMS.map((item) => {
            const active = isActive(item.href);
            return (
              <Link
                key={item.href}
                href={item.href}
                className={`px-2.5 py-2 text-xs font-semibold tracking-wide transition border-b-2 whitespace-nowrap ${
                  active
                    ? "border-[#D94E28] text-[#141312]"
                    : "border-transparent text-[#5A544C] hover:text-[#141312]"
                }`}
              >
                {item.label}
              </Link>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2 shrink-0">
          {user ? (
            <div className="flex items-center gap-1.5 sm:gap-2">
              <Link
                href="/passport"
                className="inline-flex items-center gap-1 border border-[#C98A2C]/40 bg-[#C98A2C]/12 px-2 py-1.5 text-xs font-semibold text-[#141312] transition hover:bg-[#C98A2C]/20 whitespace-nowrap"
                title="View Freezme Passport"
              >
                <Award className="h-3.5 w-3.5 text-[#C98A2C] shrink-0" />
                <span className="font-mono-data">
                  {user.passportBalance.toLocaleString("en-IN")} pts
                </span>
                {user.passportProActive && (
                  <span className="bg-[#141312] px-1 py-0.5 font-mono-data text-[9px] font-bold uppercase text-[#F4D08A]">
                    PRO
                  </span>
                )}
              </Link>

              <button
                type="button"
                onClick={openAuthModal}
                className="hidden sm:inline-flex items-center gap-1.5 border border-[#E5DDD0] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#141312] transition hover:border-[#141312] whitespace-nowrap"
              >
                <UserCircle2 className="h-3.5 w-3.5 text-[#D94E28] shrink-0" />
                <span className="max-w-[90px] truncate">{user.name.split(" ")[0]}</span>
                <span className="font-mono-data text-[10px] uppercase text-[#5A544C]">
                  {user.role}
                </span>
              </button>

              <button
                type="button"
                onClick={() => void logout()}
                className="hidden sm:inline-flex border border-[#E5DDD0] bg-white p-1.5 text-[#5A544C] transition hover:border-[#141312] hover:text-[#141312]"
                aria-label="Sign out"
                title="Sign out"
              >
                <LogOut className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={openAuthModal}
              className="border border-[#141312] bg-[#141312] px-3 py-1.5 text-xs font-semibold text-[#FAF7F2] transition hover:bg-[#D94E28] hover:border-[#D94E28] whitespace-nowrap"
            >
              Sign in
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex lg:hidden border border-[#E5DDD0] bg-white p-2 text-[#141312]"
            aria-label={mobileOpen ? "Close menu" : "Open menu"}
            aria-expanded={mobileOpen}
          >
            {mobileOpen ? <X className="h-4 w-4" /> : <Menu className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-[#E5DDD0] bg-[#FAF7F2] px-4 py-4 space-y-3">
          <div className="flex items-center justify-between text-xs text-[#5A544C] pb-2 border-b border-[#E5DDD0]">
            <span className="inline-flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-[#D94E28]" />
              Mumbai plans you can book
            </span>
            {user && (
              <span className="font-mono-data text-[#141312]">
                {user.name.split(" ")[0]} ({user.role})
              </span>
            )}
          </div>

          <nav className="grid grid-cols-2 gap-2" aria-label="Mobile navigation">
            {NAV_ITEMS.map((item) => {
              const active = isActive(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`border px-3 py-2.5 text-xs font-semibold transition ${
                    active
                      ? "border-[#D94E28] bg-white text-[#D94E28]"
                      : "border-[#E5DDD0] bg-white text-[#141312]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2 pt-2">
            <button
              type="button"
              onClick={() => {
                setMobileOpen(false);
                openAuthModal();
              }}
              className="flex-1 border border-[#141312] bg-[#141312] px-3 py-2 text-xs font-semibold text-white"
            >
              {user ? "Account" : "Sign in"}
            </button>
            {user && (
              <button
                type="button"
                onClick={() => {
                  setMobileOpen(false);
                  void logout();
                }}
                className="border border-[#E5DDD0] bg-white px-3 py-2 text-xs font-semibold text-[#5A544C]"
              >
                Sign Out
              </button>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
