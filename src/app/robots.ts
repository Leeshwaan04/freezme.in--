import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim() || "https://freezme.in";
  return {
    rules: [
      {
        userAgent: "*",
        allow: [
          "/",
          "/join",
          "/pricing",
          "/about",
          "/contact",
          "/explore",
          "/experiences/",
          "/mumbai",
          "/mumbai/",
          "/itineraries",
          "/itineraries/",
          "/plans",
          "/plans/",
        ],
        // "?prompt=" links build a fresh plan on load: not content to index, and each one
        // costs database work.
        disallow: ["/api/", "/admin", "/business", "/bookings", "/passport", "/my-crew", "/*?prompt="],
      },
    ],
    sitemap: `${siteUrl}/sitemap.xml`,
    host: siteUrl,
  };
}
