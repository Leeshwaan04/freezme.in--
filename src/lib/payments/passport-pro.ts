import { LedgerEntryType } from "@prisma/client";
import { prisma } from "@/lib/db";
import { getPassportBalance } from "@/lib/auth";

/**
 * Activates (or extends) Passport Pro for one verified payment. Each payment can be applied only
 * once, so re-verifying the same payment id (page refresh, webhook retry) never extends membership again.
 */
export async function activatePassportPro(userId: string, paymentRef: string) {
  const user = await prisma.user.findUnique({ where: { id: userId } });
  if (!user) throw new Error("User not found.");

  const marker = `Passport Pro payment ${paymentRef}`;
  const alreadyApplied = await prisma.passportLedger.findFirst({
    where: { userId, category: "PASSPORT_PRO_PAYMENT", description: marker },
  });
  if (alreadyApplied) {
    const balance = await getPassportBalance(user.id);
    return {
      passportProActive: user.passportProActive,
      passportProExpiresAt: user.passportProExpiresAt?.toISOString() ?? null,
      balance,
      alreadyPro: true,
    };
  }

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

    await tx.passportLedger.create({
      data: {
        userId: user.id,
        pointsDelta: 0,
        type: LedgerEntryType.BONUS,
        category: "PASSPORT_PRO_PAYMENT",
        description: marker,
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
