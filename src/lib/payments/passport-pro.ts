import { LedgerEntryType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getPassportBalance } from "@/lib/auth";

export async function activatePassportPro(userId: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found.");

  const expiresAt = new Date(Date.now() + 90 * 24 * 60 * 60 * 1000);
  const alreadyPro =
    user.passportProActive && (!user.passportProExpiresAt || user.passportProExpiresAt > new Date());

  const updated = await prisma.$transaction(async (tx) => {
    const nextUser = await tx.user.update({
      where: { id: user.id },
      data: {
        passportProActive: true,
        passportProExpiresAt: expiresAt,
      },
    });

    if (!alreadyPro) {
      await tx.passportLedger.create({
        data: {
          userId: user.id,
          pointsDelta: 250,
          type: LedgerEntryType.BONUS,
          category: "PASSPORT_PRO",
          description: "Passport Pro Quarterly activated (₹299) — ₹0 fees + 2x points unlocked",
        },
      });
    }

    return nextUser;
  });

  const balance = await getPassportBalance(user.id);
  return {
    passportProActive: updated.passportProActive,
    passportProExpiresAt: updated.passportProExpiresAt?.toISOString() ?? null,
    balance,
    alreadyPro,
  };
}
