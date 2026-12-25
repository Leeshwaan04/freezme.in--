import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/db";

/**
 * A partner is "verified" (its inventory can be paid for on Freezme) only when it is
 * an ACTIVE direct merchant that has at least one real PARTNER login. Anything else —
 * seeded catalog rows, affiliate feeds, unclaimed venues — is browse-only.
 */
export const verifiedPartnerWhere: Prisma.PartnerIntegrationWhereInput = {
  status: "ACTIVE",
  adapterType: "DIRECT_MERCHANT",
  users: { some: { role: "PARTNER" } },
};

export async function isVerifiedPartner(partnerId: string): Promise<boolean> {
  const count = await prisma.partnerIntegration.count({
    where: { id: partnerId, ...verifiedPartnerWhere },
  });
  return count > 0;
}
