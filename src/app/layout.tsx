import type { Metadata } from "next";
import localFont from "next/font/local";
import "./globals.css";
import { AuthProvider } from "@/components/AuthProvider";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { AuthModal } from "@/components/AuthModal";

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
    default: "Freezme — Your life. More experiences. | Mumbai Experience OS",
    template: "%s | Freezme Mumbai",
  },
  description:
    "Discover, plan, and book curated Mumbai experiences. AI Experience Concierge, live supplier fee comparisons, solo-friendly Open Social Tables, and Freezme Passport rewards.",
  keywords: [
    "things to do in mumbai",
    "mumbai experiences",
    "date night mumbai",
    "mumbai weekend plans",
    "solo meetups mumbai",
    "bandra cafes and comedy",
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
    title: "Freezme — Discover, Plan & Book Mumbai Experiences",
    description:
      "Tell Freezme what you're in the mood for. Get a timed Mumbai itinerary, compare live supplier fees, join Open Social Tables, or vote with friends.",
    images: [
      {
        url: "/images/experiences/rooftop-date.png",
        width: 1200,
        height: 900,
        alt: "Freezme Mumbai Experience OS — Rooftop dining & curated plans",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "Freezme — Your life. More experiences.",
    description:
      "Intent-first Mumbai experience discovery, Open Social Tables, group voting, and unified checkout.",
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
      "AI-powered Mumbai lifestyle and experience discovery OS with live supplier fee comparison and social group plans.",
    potentialAction: {
      "@type": "SearchAction",
      target: `${siteUrl}/?q={search_term_string}`,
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
          <Footer />
          <AuthModal />
        </AuthProvider>
      </body>
    </html>
  );
}
