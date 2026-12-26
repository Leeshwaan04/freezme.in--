import { ExperienceCategory } from "@prisma/client";
import { prisma } from "@/lib/db";
import { listedExperienceWhere } from "@/lib/partners/listed";
import { verifiedPartnerWhere } from "@/lib/partners/verified";

/** Nothing bookable matches the request, so there is no honest plan to show. */
export class NoBookablePlanError extends Error {
  constructor() {
    super("No bookable experiences match this request yet.");
    this.name = "NoBookablePlanError";
  }
}

export interface ExtractedIntent {
  mood: string;
  budgetInr: number;
  partySize: number;
  neighborhood?: string;
  wantsComedyOrShow: boolean;
  wantsDiningOrCafe: boolean;
  wantsActiveOrAdventure: boolean;
  wantsFamilyFriendly: boolean;
}

const NUMBER_WORDS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
};
const MAX_PARTY = 12;
const MIN_BUDGET_INR = 500;
const MAX_BUDGET_INR = 100000;

/** "6 friends", "dinner for 6", "group of eight", "six of us" -> head count; null when the prompt names none. */
function parsePartyCount(lower: string): number | null {
  const n = "(\\d{1,2}|" + Object.keys(NUMBER_WORDS).join("|") + ")";
  const patterns = [
    new RegExp(`\\b${n}\\s*(?:people|friends|persons|guests|pax|adults|of us|members)\\b`),
    // "for 6" / "table for 6", but not "for 7:30", "for 5 pm", "for 2 hours" or "for 3k"
    new RegExp(`\\b(?:for|party of|group of|family of|table for)\\s+${n}\\b(?![:.]\\d)(?!\\s*(?:hours?|hrs?|pm|am|mins?|minutes|k\\b|thousand))`),
  ];
  for (const re of patterns) {
    const m = lower.match(re);
    if (!m) continue;
    const value = NUMBER_WORDS[m[1]] ?? Number(m[1]);
    if (Number.isFinite(value) && value >= 1) return Math.min(MAX_PARTY, value);
  }
  return null;
}

/** "under ₹8,000", "budget 5k", "₹2.5k", "3000 rupees" -> rupees; null when the prompt names no usable budget. */
function parseBudgetInr(lower: string): number | null {
  const amount = "(\\d[\\d,]*(?:\\.\\d+)?)\\s*(k\\b|thousand)?";
  const markerFirst = new RegExp(`(?:₹|\\brs\\.?|\\binr|\\bbudget(?: of| is)?|\\bunder|\\bbelow|\\bwithin|\\bmax)\\s*${amount}`, "gi");
  const amountFirst = new RegExp(`${amount}\\s*(?:rs\\b|rupees|inr\\b|budget)`, "gi");
  const candidates = [...lower.matchAll(markerFirst), ...lower.matchAll(amountFirst)].sort(
    (a, b) => (a.index ?? 0) - (b.index ?? 0)
  );
  // "kids under 10, budget ₹4,000": skip numbers too small to be a budget and keep looking
  for (const m of candidates) {
    const value = Math.round(Number(m[1].replace(/,/g, "")) * (m[2] ? 1000 : 1));
    if (Number.isFinite(value) && value >= MIN_BUDGET_INR) return Math.min(MAX_BUDGET_INR, value);
  }
  return null;
}

export function extractIntentFromPrompt(prompt: string, overrides?: { partySize?: number; budgetInr?: number; mood?: string }): ExtractedIntent {
  const lower = prompt.toLowerCase();

  const parsedBudget = parseBudgetInr(lower);

  let partySize = overrides?.partySize ?? 2;
  if (!overrides?.partySize) {
    // An explicit head count ("6 friends", "dinner for 6", "six of us") beats a vibe word like "date"
    const explicitCount = parsePartyCount(lower);
    if (explicitCount !== null) partySize = explicitCount;
    else if (/\b(couple|date|two|romantic|partner)\b/.test(lower)) partySize = 2;
    else if (/\b(solo|alone|myself)\b/.test(lower)) partySize = 1;
    else if (/\b(family|parents|kids|children)\b/.test(lower)) partySize = 4;
    else if (/\b(friends|group|squad|birthday|gang)\b/.test(lower)) partySize = 4;
  }

  let mood = overrides?.mood ?? "date-night";
  if (!overrides?.mood) {
    if (/\b(date|romantic|couple|anniversary|candle|sunset|rooftop)\b/.test(lower)) mood = "date-night";
    else if (/\b(adventure|exciting|bored|kart|kayak|escape|thrill|bowling|trek)\b/.test(lower)) mood = "adventure";
    else if (/\b(relax|unwind|spa|calm|jazz|brunch|slow|chill)\b/.test(lower)) mood = "relax-unwind";
    else if (/\b(friends|birthday|group|comedy|party|concert|nightlife|squad)\b/.test(lower)) mood = "fun-with-friends";
  }

  const neighborhoods = ["Bandra West", "Colaba", "Lower Parel", "Kala Ghoda", "Juhu", "Andheri West", "Powai", "Worli"];
  const matchedNeighborhood = neighborhoods.find((n) => lower.includes(n.toLowerCase().split(" ")[0]));

  return {
    mood,
    budgetInr: overrides?.budgetInr ?? parsedBudget ?? 5000,
    partySize,
    neighborhood: matchedNeighborhood,
    wantsComedyOrShow: /\b(comedy|concert|live|music|movie|show|gig|jazz)\b/.test(lower),
    wantsDiningOrCafe: /\b(dinner|coffee|cafe|brunch|rooftop|food|eat|drink|date)\b/.test(lower),
    wantsActiveOrAdventure: /\b(exciting|bored|kart|escape|sport|kayak|bowling|padel|adventure)\b/.test(lower),
    wantsFamilyFriendly: /\b(parents|children|kids|family)\b/.test(lower),
  };
}

export async function generateConciergeItinerary(params: {
  prompt: string;
  partySize?: number;
  budgetInr?: number;
  mood?: string;
  userId?: string;
}) {
  const intent = extractIntentFromPrompt(params.prompt, {
    partySize: params.partySize,
    budgetInr: params.budgetInr,
    mood: params.mood,
  });

  const candidates = await prisma.experienceCatalog.findMany({
    where: {
      city: "Mumbai",
      minGroupSize: { lte: intent.partySize },
      maxGroupSize: { gte: intent.partySize },
      // Only suggest what a visitor can actually book (on Freezme or a real listing elsewhere)
      AND: [listedExperienceWhere()],
    },
    include: {
      liveSlots: {
        where: {
          availableUnits: { gte: intent.partySize },
          expiresAt: { gt: new Date() },
          startsAt: { gt: new Date() },
          partner: verifiedPartnerWhere,
        },
        orderBy: { finalPriceInr: "asc" },
        take: 1,
      },
      outgoingEdges: {
        include: { toExperience: true },
      },
    },
    orderBy: [{ isFeatured: "desc" }, { rating: "desc" }],
  });

  const candidateByFreezmeId = new Map(candidates.map((c) => [c.freezmeId, c]));

  // Plans come from the built-in planner only: no AI or third-party model is called.
  const llmProvider = "experience-graph-local";

  let chosenStops: Array<{
    experience: (typeof candidates)[number];
    timeLabel: string;
    roleLabel: string;
    rationale: string;
  }> = [];

  let title = "";
  let summary = "";

  if (chosenStops.length === 0) {
    // Built-in planner: scores experiences on mood, area, budget and what pairs well together
    const perPersonBudget = intent.budgetInr / Math.max(1, intent.partySize);
    const scored = candidates
      .map((c) => {
        let score = c.rating * 10;
        if (c.moodTags.includes(intent.mood)) score += 25;
        if (intent.neighborhood && c.neighborhood === intent.neighborhood) score += 18;
        if (intent.wantsFamilyFriendly && c.vibeKeywords.includes("family")) score += 25;
        if (intent.wantsComedyOrShow && c.category === ExperienceCategory.EVENTS) score += 20;
        if (intent.wantsActiveOrAdventure && (c.category === ExperienceCategory.ACTIVITIES || c.category === ExperienceCategory.SPORTS)) {
          score += 22;
        }
        if (c.indicativePriceInr <= perPersonBudget) score += 10;
        else score -= 15;
        return { exp: c, score };
      })
      .sort((a, b) => b.score - a.score);

    const picked: (typeof candidates)[number][] = [];
    let runningCost = 0;

    // 1. Anchor experience
    const anchor = scored.find((s) => s.exp.indicativePriceInr * intent.partySize <= intent.budgetInr * 0.65)?.exp ?? scored[0]?.exp;
    if (anchor) {
      picked.push(anchor);
      runningCost += anchor.indicativePriceInr * intent.partySize;
    }

    // 2. Follow Experience Graph edges first
    if (anchor) {
      for (const edge of anchor.outgoingEdges) {
        const nextExp = candidateByFreezmeId.get(edge.toExperience.freezmeId);
        if (
          nextExp &&
          !picked.some((p) => p.id === nextExp.id) &&
          runningCost + nextExp.indicativePriceInr * intent.partySize <= intent.budgetInr
        ) {
          picked.push(nextExp);
          runningCost += nextExp.indicativePriceInr * intent.partySize;
          if (picked.length >= 3) break;
        }
      }
    }

    // 3. Fill remaining complementary slots up to 3 stops (or 2 for tight budgets)
    const targetStops = intent.budgetInr <= 2400 ? 2 : 3;
    for (const candidate of scored) {
      if (picked.length >= targetStops) break;
      const exp = candidate.exp;
      if (picked.some((p) => p.id === exp.id)) continue;
      if (picked.some((p) => p.category === exp.category && p.subcategory === exp.subcategory)) continue;
      const cost = exp.indicativePriceInr * intent.partySize;
      if (runningCost + cost <= intent.budgetInr) {
        picked.push(exp);
        runningCost += cost;
      }
    }

    const ordered = [...picked].sort((a, b) => {
      const rank = (cat: ExperienceCategory, sub: string) => {
        if (/coffee|brunch|caf[eé]|bakery/i.test(sub)) return 1;
        if (cat === "ACTIVITIES" || cat === "SPORTS") return 2;
        if (cat === "EVENTS" || cat === "MOVIES") return 3;
        if (cat === "DINING") return 4;
        return 5;
      };
      return rank(a.category, a.subcategory) - rank(b.category, b.subcategory);
    });

    const defaultSlots =
      ordered.length === 2 ? ["5:30 PM", "8:00 PM"] : ["5:00 PM", "7:00 PM", "9:00 PM"];

    chosenStops = ordered.map((exp, idx) => ({
      experience: exp,
      timeLabel: defaultSlots[idx] ?? `${5 + idx * 2}:00 PM`,
      roleLabel: exp.subcategory,
      rationale:
        idx === 0
          ? `Start in ${exp.neighborhood} at ${exp.title}.`
          : `Then ${exp.neighborhood === ordered[0].neighborhood ? "stay in" : "head to"} ${exp.neighborhood} for ${exp.title}.`,
    }));

    const moodLabel =
      intent.mood === "date-night"
        ? "Evening Out"
        : intent.mood === "fun-with-friends"
          ? "Crew Outing"
          : intent.mood === "adventure"
            ? "Adrenaline Plan"
            : "Unwind Escape";

    // Name the area only if the plan is actually there, and only claim the budget when it fits
    const areas = Array.from(new Set(chosenStops.map((s) => s.experience.neighborhood)));
    const inAskedArea = intent.neighborhood && areas.includes(intent.neighborhood);
    const planTotal = chosenStops.reduce((sum, s) => sum + s.experience.indicativePriceInr * intent.partySize, 0);
    const budgetLabel = `₹${intent.budgetInr.toLocaleString("en-IN")}`;
    title = `${inAskedArea ? intent.neighborhood : "Mumbai"} ${moodLabel} for ${intent.partySize}`;
    summary =
      `${chosenStops.length === 1 ? "One stop" : `${chosenStops.length} stops`} in ${areas.join(" & ")}` +
      (planTotal <= intent.budgetInr
        ? `, estimated within your ${budgetLabel} budget.`
        : `. Estimated ₹${planTotal.toLocaleString("en-IN")} for ${intent.partySize}, more than your ${budgetLabel} budget: nothing bookable fits it yet.`) +
      (intent.neighborhood && !inAskedArea ? ` Nothing in ${intent.neighborhood} can be booked yet.` : "");
  }

  if (chosenStops.length === 0) {
    throw new NoBookablePlanError();
  }

  const estimatedTotalInr = chosenStops.reduce(
    (sum, s) => sum + s.experience.indicativePriceInr * intent.partySize,
    0
  );

  const created = await prisma.itinerary.create({
    data: {
      title,
      prompt: params.prompt,
      city: "Mumbai",
      mood: intent.mood,
      partySize: intent.partySize,
      budgetInr: intent.budgetInr,
      estimatedTotalInr,
      llmProvider,
      isLiveVerified: false,
      summary,
      userId: params.userId ?? null,
      stops: {
        create: chosenStops.map((s, idx) => ({
          stepOrder: idx + 1,
          timeLabel: s.timeLabel,
          roleLabel: s.roleLabel,
          experienceId: s.experience.id,
          slotId: s.experience.liveSlots[0]?.id ?? null,
          estimatedCostInr: s.experience.indicativePriceInr * intent.partySize,
          rationale: s.rationale,
        })),
      },
    },
    include: {
      stops: {
        include: {
          experience: true,
          slot: true,
        },
        orderBy: { stepOrder: "asc" },
      },
    },
  });

  await prisma.searchLog
    .create({
      data: {
        queryText: params.prompt,
        moodFilter: intent.mood,
        maxBudgetInr: intent.budgetInr,
        resultCount: created.stops.length,
        source: "AI_CONCIERGE",
        userId: params.userId ?? null,
      },
    })
    .catch(() => undefined);

  return created;
}
