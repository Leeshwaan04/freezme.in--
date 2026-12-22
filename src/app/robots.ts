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
          "/compare-fees",
          "/plans",
          "/plans/",
          "/architecture",
        ],
        disallow: ["/api/", "/admin", "/business", "/bookings", "/passport"],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
