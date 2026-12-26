import { CREW_AREAS, CREW_FORMATS, CREW_GENDERS, CREW_QUESTIONS } from "@/lib/crews/quiz";

/** Everything the /join flow collects. Mirrored to sessionStorage so a refresh keeps it. */
export interface JoinDraft {
  step: string;
  answers: Record<string, string | string[]>;
  areas: string[];
  formats: string[];
  /** The Saturday asked for; null with slotChosen means "invite me to the next one". */
  slotId: string | null;
  slotChosen: boolean;
  firstName: string;
  birthYear: string;
  gender: string;
  /** Ten digits, without +91. */
  phone: string;
  friendEmail: string;
  acceptRules: boolean;
  marketingOptIn: boolean;
  email: string;
}

export const JOIN_DRAFT_KEY = "freezme:crew-join:v1";

export const QUIZ_STEP_PREFIX = "q:";

export const EMPTY_DRAFT: JoinDraft = {
  step: `${QUIZ_STEP_PREFIX}${CREW_QUESTIONS[0].id}`,
  answers: {},
  areas: [],
  formats: [],
  slotId: null,
  slotChosen: false,
  firstName: "",
  birthYear: "",
  gender: "",
  phone: "",
  friendEmail: "",
  acceptRules: false,
  marketingOptIn: false,
  email: "",
};

const str = (v: unknown, max = 120) => (typeof v === "string" ? v.slice(0, max) : "");
const idsIn = (v: unknown, allowed: readonly { id: string }[]) =>
  Array.isArray(v) ? [...new Set(v.filter((x): x is string => typeof x === "string" && allowed.some((a) => a.id === x)))] : [];

/** Keep only well-formed values from a stored draft, so an old or edited copy can't break the flow. */
export function sanitizeDraft(raw: unknown): JoinDraft {
  if (!raw || typeof raw !== "object") return EMPTY_DRAFT;
  const r = raw as Record<string, unknown>;

  const answers: JoinDraft["answers"] = {};
  const rawAnswers = (r.answers && typeof r.answers === "object" ? r.answers : {}) as Record<string, unknown>;
  for (const q of CREW_QUESTIONS) {
    const v = rawAnswers[q.id];
    if (q.kind === "single") {
      if (typeof v === "string" && q.options.some((o) => o.id === v)) answers[q.id] = v;
    } else {
      const picked = idsIn(v, q.options).slice(0, q.max ?? q.options.length);
      if (picked.length) answers[q.id] = picked;
    }
  }

  const gender = str(r.gender, 20);
  return {
    step: str(r.step, 40) || EMPTY_DRAFT.step,
    answers,
    areas: idsIn(r.areas, CREW_AREAS),
    formats: idsIn(r.formats, CREW_FORMATS),
    slotId: typeof r.slotId === "string" && r.slotId.length <= 40 ? r.slotId : null,
    slotChosen: r.slotChosen === true,
    firstName: str(r.firstName, 40),
    birthYear: str(r.birthYear, 4),
    gender: CREW_GENDERS.some((g) => g.id === gender) ? gender : "",
    phone: str(r.phone, 14),
    friendEmail: str(r.friendEmail, 120),
    acceptRules: r.acceptRules === true,
    marketingOptIn: r.marketingOptIn === true,
    email: str(r.email, 120),
  };
}

export function readStoredDraft(): JoinDraft {
  try {
    const raw = window.sessionStorage.getItem(JOIN_DRAFT_KEY);
    return raw ? sanitizeDraft(JSON.parse(raw)) : EMPTY_DRAFT;
  } catch {
    return EMPTY_DRAFT;
  }
}

export function storeDraft(draft: JoinDraft): void {
  try {
    window.sessionStorage.setItem(JOIN_DRAFT_KEY, JSON.stringify(draft));
  } catch {
    // Private browsing or a full quota: the flow still works, it just won't survive a refresh.
  }
}

export function clearStoredDraft(): void {
  try {
    window.sessionStorage.removeItem(JOIN_DRAFT_KEY);
  } catch {
    // Nothing to clear.
  }
}
