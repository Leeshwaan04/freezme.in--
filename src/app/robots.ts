import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/experiences/",
          "/mumbai",
          "/mumbai/",
          "/itineraries",
          "/itineraries/",
          "/plans",
          "/plans/",
        ],
        // "/?prompt=" links build a fresh AI plan on load: not content to index, and not worth
        // spending model calls on crawlers.
        disallow: ["/api/", "/admin", "/business", "/bookings", "/passport", "/*?prompt="],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
