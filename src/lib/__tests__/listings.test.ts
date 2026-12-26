import { describe, expect, it } from "vitest";
import {
  LINKED_FREEZME_IDS,
  PLATFORM_NAMES,
  bookOnLabel,
  externalListingsFor,
} from "@/lib/partners/external-listings";
import { keepListedPlans } from "@/lib/partners/listed";
import { REAL_VENUE_CONTENT } from "../../../prisma/real-venues";

describe("external listings", () => {
  it("only holds https links on known sites, each with the date it was checked", () => {
    expect(LINKED_FREEZME_IDS.length).toBeGreaterThan(0);
    for (const id of LINKED_FREEZME_IDS) {
      expect(id).toMatch(/^FRZ-MUM-\d{3}$/);
      const listings = externalListingsFor(id);
      expect(new Set(listings.map((l) => l.url)).size, `${id} has duplicate links`).toBe(listings.length);
      for (const l of listings) {
        const url = new URL(l.url);
        expect(url.protocol, l.url).toBe("https:");
        expect(Object.keys(PLATFORM_NAMES)).toContain(l.platform);
        expect(l.checkedOn).toMatch(/^\d{4}-\d{2}-\d{2}$/);
        expect(Number.isNaN(Date.parse(l.checkedOn))).toBe(false);
        expect(l.label.trim().length).toBeGreaterThan(0);
        if (l.platform === "DISTRICT") expect(url.hostname).toBe("www.district.in");
        if (l.platform === "BOOKMYSHOW") expect(url.hostname).toBe("in.bookmyshow.com");
      }
    }
  });

  it("returns nothing for an experience without a listing", () => {
    expect(externalListingsFor("FRZ-MUM-999")).toEqual([]);
  });

  it("labels the button with the site's name", () => {
    expect(bookOnLabel({ platform: "DISTRICT", url: "https://www.district.in/x", label: "x", checkedOn: "2026-12-26" })).toBe(
      "Book on District"
    );
    expect(bookOnLabel({ platform: "VENUE", url: "https://example.org", label: "x", checkedOn: "2026-12-26" })).toBe(
      "Book on the venue's website"
    );
  });

  it("keeps the checked venue wording and the links in step", () => {
    expect(Object.keys(REAL_VENUE_CONTENT).sort()).toEqual([...LINKED_FREEZME_IDS].sort());
  });
});

describe("curated plans only show bookable stops", () => {
  const plan = (id: string, stops: Array<[string, number]>) => ({
    id,
    estimatedTotalInr: stops.reduce((s, [, c]) => s + c, 0),
    stops: stops.map(([experienceId, estimatedCostInr]) => ({ experienceId, estimatedCostInr })),
  });

  it("drops unbookable stops, recounts the total, and hides plans left with one stop", () => {
    const listed = new Set(["a", "b"]);
    const kept = keepListedPlans(
      [plan("all", [["a", 100], ["b", 200]]), plan("some", [["a", 100], ["x", 900], ["b", 200]]), plan("one", [["a", 100], ["x", 900]])],
      listed
    );
    expect(kept.map((p) => p.id)).toEqual(["all", "some"]);
    expect(kept[0].estimatedTotalInr).toBe(300);
    expect(kept[1].stops.map((s) => s.experienceId)).toEqual(["a", "b"]);
    expect(kept[1].estimatedTotalInr).toBe(300);
  });
});
