import { NextResponse } from "next/server";
import { getCurrentUser, getPassportBalance } from "@/lib/auth";

export async function GET() {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ user: null });
  }
  const passportBalance = await getPassportBalance(user.id);
  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      role: user.role,
      partnerId: user.partnerId,
      partnerName: user.partner?.name ?? null,
      passportBalance,
      passportProActive: user.passportProActive,
      passportProExpiresAt: user.passportProExpiresAt?.toISOString() ?? null,
      preferenceProfile: user.preferenceProfile,
    },
  });
}
