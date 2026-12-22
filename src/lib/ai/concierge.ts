import { ExperienceCategory } from "@prisma/client";
import { prisma } from "@/lib/db";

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

export function extractIntentFromPrompt(prompt: string, overrides?: { partySize?: number; budgetInr?: number; mood?: string }): ExtractedIntent {
  const lower = prompt.toLowerCase();

  const budgetMatch = lower.match(/(?:₹|rs\.?|inr|budget|under)\s*(\d[\d,]*)/i);
  const parsedBudget = budgetMatch ? Number(budgetMatch[1].replace(/,/g, "")) : 5000;

  let partySize = overrides?.partySize ?? 2;
  if (!overrides?.partySize) {
    if (/\b(couple|date|two|romantic|partner)\b/.test(lower)) partySize = 2;
    else if (/\b(solo|alone|myself)\b/.test(lower)) partySize = 1;
    else {
      const countMatch = lower.match(/\b(\d+)\s*(?:people|friends|persons|guests|pax|of us)\b/);
      if (countMatch) partySize = Math.min(12, Math.max(1, Number(countMatch[1])));
      else if (/\b(six)\b/.test(lower)) partySize = 6;
      else if (/\b(four|family)\b/.test(lower)) partySize = 4;
      else if (/\b(friends|group|squad|birthday)\b/.test(lower)) partySize = 4;
    }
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
    budgetInr: overrides?.budgetInr ?? (Number.isFinite(parsedBudget) && parsedBudget >= 500 ? parsedBudget : 5000),
    partySize,
    neighborhood: matchedNeighborhood,
    wantsComedyOrShow: /\b(comedy|concert|live|music|movie|show|gig|jazz)\b/.test(lower),
    wantsDiningOrCafe: /\b(dinner|coffee|cafe|brunch|rooftop|food|eat|drink|date)\b/.test(lower),
    wantsActiveOrAdventure: /\b(exciting|bored|kart|escape|sport|kayak|bowling|padel|adventure)\b/.test(lower),
    wantsFamilyFriendly: /\b(parents|children|kids|family)\b/.test(lower),
  };
}

interface LlmPlannedStop {
  freezmeId: string;
  timeLabel: string;
  roleLabel: string;
  rationale: string;
}

interface LlmItineraryPlan {
  title: string;
  summary: string;
  stops: LlmPlannedStop[];
}

async function callGeminiConcierge(systemPrompt: string, userPrompt: string): Promise<LlmItineraryPlan | null> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) return null;

  const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
  const res = await fetch(url, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      contents: [{ role: "user", parts: [{ text: `${systemPrompt}\n\nUser request:\n${userPrompt}` }] }],
      generationConfig: {
        temperature: 0.4,
        responseMimeType: "application/json",
      },
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!rawText) return null;
  try {
    return JSON.parse(rawText) as LlmItineraryPlan;
  } catch {
    return null;
  }
}

async function callOpenAiConcierge(systemPrompt: string, userPrompt: string): Promise<LlmItineraryPlan | null> {
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return null;

  const res = await fetch("https://api.openai.com/v1/chat/completions", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: "gpt-4o-mini",
      temperature: 0.4,
      response_format: { type: "json_object" },
      messages: [
        { role: "system", content: systemPrompt },
        { role: "user", content: userPrompt },
      ],
    }),
  });

  if (!res.ok) return null;
  const data = await res.json();
  const rawText = data?.choices?.[0]?.message?.content;
  if (!rawText) return null;
  try {
    return JSON.parse(rawText) as LlmItineraryPlan;
  } catch {
    return null;
  }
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
    },
    include: {
      liveSlots: {
        where: { availableUnits: { gte: intent.partySize }, expiresAt: { gt: new Date() } },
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

  const catalogDigest = candidates.map((c) => ({
    freezmeId: c.freezmeId,
    title: c.title,
    category: c.category,
    subcategory: c.subcategory,
    neighborhood: c.neighborhood,
    moodTags: c.moodTags,
    perPersonEstimateInr: c.indicativePriceInr,
    estimatedForPartyInr: c.indicativePriceInr * intent.partySize,
    durationMinutes: c.durationMinutes,
    pairsWith: c.outgoingEdges.map((e) => `${e.toExperience.freezmeId} (${e.relationType}: ${e.reason})`),
  }));

  const systemPrompt = `You are Freezme Experience OS Concierge for Mumbai.
Build a cohesive 3-stop (or 2-stop if budget is tight under ₹2200) experience itinerary ONLY using freezmeId values from the provided catalog JSON.
Total estimatedForPartyInr across chosen stops MUST stay at or below the user's budget (${intent.budgetInr} INR) for ${intent.partySize} people whenever feasible.
Respond strictly as JSON:
{
  "title": "Short editorial itinerary title",
  "summary": "1-2 sentence explanation of why these stops flow naturally together in Mumbai",
  "stops": [
    {
      "freezmeId": "exact freezmeId from catalog",
      "timeLabel": "e.g. 5:00 PM",
      "roleLabel": "e.g. Coffee & Dessert",
      "rationale": "1 short sentence explaining why this stop fits"
    }
  ]
}
Catalog:\n${JSON.stringify(catalogDigest)}`;

  const providerPref = process.env.FREEZME_LLM_PROVIDER ?? "auto";
  let llmPlan: LlmItineraryPlan | null = null;
  let llmProvider = "experience-graph-local";

  if (providerPref === "gemini" || (providerPref === "auto" && process.env.GEMINI_API_KEY)) {
    llmPlan = await callGeminiConcierge(systemPrompt, params.prompt).catch(() => null);
    if (llmPlan) llmProvider = "gemini-2.5-flash";
  }
  if (!llmPlan && (providerPref === "openai" || (providerPref === "auto" && process.env.OPENAI_API_KEY))) {
    llmPlan = await callOpenAiConcierge(systemPrompt, params.prompt).catch(() => null);
    if (llmPlan) llmProvider = "openai-gpt-4o-mini";
  }

  let chosenStops: Array<{
    experience: (typeof candidates)[number];
    timeLabel: string;
    roleLabel: string;
    rationale: string;
  }> = [];

  let title = "";
  let summary = "";

  if (llmPlan && Array.isArray(llmPlan.stops) && llmPlan.stops.length > 0) {
    const valid = llmPlan.stops
      .map((s) => {
        const exp = candidateByFreezmeId.get(s.freezmeId);
        if (!exp) return null;
        return {
          experience: exp,
          timeLabel: s.timeLabel || "6:30 PM",
          roleLabel: s.roleLabel || exp.subcategory,
          rationale: s.rationale || exp.subtitle,
        };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);

    if (valid.length >= 2) {
      chosenStops = valid;
      title = llmPlan.title;
      summary = llmPlan.summary;
    }
  }

  if (chosenStops.length === 0) {
    // Deterministic Experience Graph Planner fallback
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
        if (/coffee|brunch|cafe|bakery/i.test(sub)) return 1;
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
          ? `Kick off in ${exp.neighborhood} with ${exp.subtitle.toLowerCase()}.`
          : `Seamless transition ${exp.neighborhood === ordered[0].neighborhood ? "within " + exp.neighborhood : "nearby in " + exp.neighborhood} matching your ${intent.mood.replace("-", " ")} vibe.`,
    }));

    const moodLabel =
      intent.mood === "date-night"
        ? "Date Night"
        : intent.mood === "fun-with-friends"
          ? "Crew Outing"
          : intent.mood === "adventure"
            ? "Adrenaline Plan"
            : "Unwind Escape";

    title = `${intent.neighborhood ?? "Mumbai"} ${moodLabel} for ${intent.partySize}`;
    summary = `Curated ${chosenStops.length}-stop itinerary across ${Array.from(
      new Set(chosenStops.map((s) => s.experience.neighborhood))
    ).join(" & ")} built within your ₹${intent.budgetInr.toLocaleString("en-IN")} budget.`;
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
