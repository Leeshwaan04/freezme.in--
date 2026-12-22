import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { getLiveComparedOffers } from "@/lib/partners/registry";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const itinerary = await prisma.itinerary.findUnique({
      where: { id },
      include: {
        stops: {
          include: { experience: true },
          orderBy: { stepOrder: "asc" },
        },
      },
    });

    if (!itinerary) {
      return NextResponse.json({ error: "Itinerary not found." }, { status: 404 });
    }

    let verifiedTotal = 0;
    let allAvailable = true;

    for (const stop of itinerary.stops) {
      const comparison = await getLiveComparedOffers(stop.experienceId);
      const bestOffer = comparison.offers.find((o) => o.availableUnits >= itinerary.partySize) ?? comparison.offers[0];

      if (!bestOffer || bestOffer.availableUnits < itinerary.partySize) {
        allAvailable = false;
        verifiedTotal += stop.estimatedCostInr;
        continue;
      }

      const stopLiveTotal = bestOffer.finalPriceInr * itinerary.partySize;
      verifiedTotal += stopLiveTotal;

      await prisma.itineraryStop.update({
        where: { id: stop.id },
        data: {
          slotId: bestOffer.slotId,
          estimatedCostInr: stopLiveTotal,
        },
      });
    }

    const updated = await prisma.itinerary.update({
      where: { id: itinerary.id },
      data: {
        isLiveVerified: allAvailable,
        estimatedTotalInr: verifiedTotal,
      },
      include: {
        stops: {
          include: { experience: true, slot: true },
          orderBy: { stepOrder: "asc" },
        },
      },
    });

    return NextResponse.json({
      itinerary: updated,
      allStopsAvailable: allAvailable,
      verifiedAt: new Date().toISOString(),
    });
  } catch (error) {
    console.error("Verify live failed:", error);
    return NextResponse.json({ error: "Failed to verify live partner availability." }, { status: 500 });
  }
}
