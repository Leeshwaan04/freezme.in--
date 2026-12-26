import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AuthModal } from "@/components/AuthModal";
import { HideOnPaths } from "@/components/HideOnPaths";

const instrumentSerif = localFont({
  src: [
    {
      path: "./fonts/InstrumentSerif-Regular.woff2",
      weight: "400",
      style: "normal",
    },
    {
      path: "./fonts/InstrumentSerif-Italic.woff2",
      weight: "400",
      style: "italic",
    },
  ],
  variable: "--font-instrument-serif",
  display: "swap",
});

const plusJakarta = localFont({
  src: "./fonts/PlusJakartaSans-Variable.woff2",
  weight: "400 700",
  style: "normal",
  variable: "--font-plus-jakarta",
  display: "swap",
});

const jetbrainsMono = localFont({
  src: "./fonts/JetBrainsMono-Variable.woff2",
  weight: "400 600",
  style: "normal",
  variable: "--font-jetbrains-mono",
  display: "swap",
});

const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";

export const metadata: Metadata = {
  metadataBase: new URL(siteUrl),
  title: {
    default: "Freezme — Meet five new people this Saturday in Mumbai",
    template: "%s | Freezme Mumbai",
  },
  description:
    "Take a 2-minute quiz and Freezme matches you with five people you'll get along with for a Saturday in Mumbai: a café, a comedy show, go-karting or a film. Free to join. At the venue, everyone pays for what they order.",
  keywords: [
    "make friends in mumbai",
    "meet new people mumbai",
    "things to do in mumbai on saturday",
    "mumbai social groups",
    "new in mumbai",
    "freezme crews",
    "freezme",
  ],
  alternates: {
    canonical: "/",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: siteUrl,
    siteName: "Freezme",
    title: "Meet five new people this Saturday — Freezme Crews, Mumbai",
    description:
      "A 2-minute quiz, a crew of six, a real Saturday plan in Mumbai. Free to join; at the venue, everyone pays for their own order.",
    images: [
      {
        url: "/images/experiences/rooftop-date.png",
        width: 1200,
        height: 900,
        alt: "Freezme Crews — six people, one Saturday in Mumbai",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Meet five new people this Saturday — Freezme Crews",
    description:
      "Take a 2-minute quiz and we'll match you with five people for a Saturday in Mumbai. Free to join.",
    images: ["/images/experiences/rooftop-date.png"],
  },
  appleWebApp: {
    capable: true,
    title: "Freezme",
    statusBarStyle: "default",
  },
  verification: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION
    ? { google: process.env.NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION }
    : undefined,
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const orgJsonLd = {
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Freezme",
    url: siteUrl,
    description:
      "Freezme Crews: six people, matched by a short quiz, spend a Saturday in Mumbai together.",
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/explore?q={search_term_string}`,
      "query-input": "required name=search_term_string",
    },
  };

  return (
    <html
      lang="en"
      className={`${instrumentSerif.variable} ${plusJakarta.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-screen flex flex-col editorial-paper-bg text-[#141312]">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(orgJsonLd) }}
        />
        <AuthProvider>
          <Navbar />
          <main className="flex-1">{children}</main>
          <HideOnPaths paths={["/join"]}>
            <Footer />
          </HideOnPaths>
          <AuthModal />
        </AuthProvider>
      </body>
    </html>
  );
}
