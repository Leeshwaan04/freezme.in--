import { prisma } from "@/lib/db";

export async function recordAnalyticsEvent(params: {
  eventName: string;
  path?: string;
  userId?: string | null;
  meta?: Record<string, string | number | boolean>;
}): Promise<void> {
  try {
    await prisma.analyticsEvent.create({
      data: {
        eventName: params.eventName,
        path: params.path ?? null,
        userId: params.userId ?? null,
        meta: params.meta ?? {},
      },
    });
  } catch {
    // Never fail user flows because of telemetry persistence
  }
}
