import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Freezme — Mumbai evening plans",
    short_name: "Freezme",
    description:
      "Discover, plan, and book curated Mumbai experiences, Open Social Tables, and unified group outings.",
    start_url: "/",
    display: "standalone",
    background_color: "#FAF7F2",
    theme_color: "#D94E28",
    orientation: "portrait",
    categories: ["lifestyle", "social", "entertainment", "food"],
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "any",
      },
    ],
  };
}
