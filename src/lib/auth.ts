import crypto from "crypto";
import { cookies, headers } from "next/headers";
import { prisma } from "@/lib/db";

const SESSION_COOKIE_NAME = "freezme_session";
const SESSION_TTL_DAYS = 14;

function getSessionSecret(): string {
  return process.env.FREEZME_SESSION_SECRET || "freezme-local-dev-secret-change-in-production";
}

export function getAdminEmails(): string[] {
  return (process.env.FREEZME_ADMIN_EMAILS ?? "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function isAdminEmail(email: string): boolean {
  return getAdminEmails().includes(email.trim().toLowerCase());
}

/** Admin power is controlled only by FREEZME_ADMIN_EMAILS; the stored role can neither grant nor keep it. */
export function resolveEffectiveRole<R extends string>(email: string, storedRole: R): R | "ADMIN" | "CONSUMER" {
  if (isAdminEmail(email)) return "ADMIN";
  if (storedRole === "ADMIN") return "CONSUMER";
  return storedRole;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derived = crypto.scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const [salt, keyHex] = storedHash.split(":");
  if (!salt || !keyHex) return false;
  const keyBuf = Buffer.from(keyHex, "hex");
  const derivedBuf = crypto.scryptSync(password, salt, 64);
  if (keyBuf.length !== derivedBuf.length) return false;
  return crypto.timingSafeEqual(keyBuf, derivedBuf);
}

function hashToken(rawToken: string): string {
  return crypto
    .createHmac("sha256", getSessionSecret())
    .update(rawToken)
    .digest("hex");
}

export async function createUserSession(userId: string): Promise<{ rawToken: string; expiresAt: Date }> {
  const rawToken = crypto.randomBytes(32).toString("hex");
  const tokenHash = hashToken(rawToken);
  const expiresAt = new Date(Date.now() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  await prisma.session.create({
    data: {
      userId,
      tokenHash,
      expiresAt,
    },
  });

  return { rawToken, expiresAt };
}

export async function setSessionCookie(rawToken: string, expiresAt: Date): Promise<void> {
  const [cookieStore, headerStore] = await Promise.all([cookies(), headers()]);
  const isHttps =
    headerStore.get("x-forwarded-proto") === "https" ||
    process.env.FORCE_SECURE_COOKIES === "true";
  cookieStore.set(SESSION_COOKIE_NAME, rawToken, {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: isHttps,
    expires: expiresAt,
  });
}

export async function clearSessionCookie(): Promise<void> {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (rawToken) {
    await prisma.session.deleteMany({
      where: { tokenHash: hashToken(rawToken) },
    });
  }
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser() {
  const cookieStore = await cookies();
  const rawToken = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!rawToken) return null;

  const session = await prisma.session.findUnique({
    where: { tokenHash: hashToken(rawToken) },
    include: {
      user: {
        include: {
          preferenceProfile: true,
          partner: true,
        },
      },
    },
  });

  if (!session || session.expiresAt < new Date()) {
    if (session) {
      await prisma.session.delete({ where: { id: session.id } }).catch(() => undefined);
    }
    return null;
  }

  return { ...session.user, role: resolveEffectiveRole(session.user.email, session.user.role) as typeof session.user.role };
}

export async function getPassportBalance(userId: string): Promise<number> {
  const agg = await prisma.passportLedger.aggregate({
    where: { userId },
    _sum: { pointsDelta: true },
  });
  return agg._sum.pointsDelta ?? 0;
}
