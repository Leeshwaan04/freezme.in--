import { z } from "zod";
import {
  CREW_AREAS,
  CREW_FORMATS,
  CREW_GENDERS,
  CREW_MAX_AGE,
  CREW_MIN_AGE,
  CREW_QUESTIONS,
  ageReachedInYear,
} from "@/lib/crews/quiz";

/** Browser-safe validation shared by the /join flow and POST /api/crews/join. */

const ids = (list: readonly { id: string }[]) => list.map((c) => c.id);

/** "+91 98765 43210", "098765 43210" or "9876543210" become "+919876543210"; anything else is null. */
export function normalizeIndianMobile(input: string): string | null {
  const digits = input.replace(/\D/g, "");
  const local = digits.length === 12 && digits.startsWith("91")
    ? digits.slice(2)
    : digits.length === 11 && digits.startsWith("0")
      ? digits.slice(1)
      : digits;
  return /^[6-9]\d{9}$/.test(local) ? `+91${local}` : null;
}

/** Every quiz question answered with options that exist, and multi answers within their limit. */
export function quizAnswersProblem(answers: Record<string, unknown>): string | null {
  for (const q of CREW_QUESTIONS) {
    const value = answers[q.id];
    const allowed = ids(q.options);
    if (q.kind === "single") {
      if (typeof value !== "string" || !allowed.includes(value)) return `Please answer: ${q.prompt}`;
    } else {
      const max = q.max ?? q.options.length;
      if (
        !Array.isArray(value) ||
        value.length < 1 ||
        value.length > max ||
        new Set(value).size !== value.length ||
        !value.every((v) => typeof v === "string" && allowed.includes(v))
      ) {
        return `Please answer: ${q.prompt}`;
      }
    }
  }
  const unknown = Object.keys(answers).filter((k) => !CREW_QUESTIONS.some((q) => q.id === k));
  return unknown.length ? "The quiz answers include a question we don't ask." : null;
}

const pickFrom = (list: readonly { id: string }[], label: string) =>
  z
    .array(z.string())
    .min(1, `Pick at least one ${label}.`)
    .max(list.length)
    .refine((v) => new Set(v).size === v.length && v.every((x) => ids(list).includes(x)), {
      message: `Pick ${label}s from the list.`,
    });

export const crewJoinSchema = z
  .object({
    answers: z.record(z.string(), z.union([z.string(), z.array(z.string())])),
    areas: pickFrom(CREW_AREAS, "area"),
    formats: pickFrom(CREW_FORMATS, "plan"),
    /** A Saturday to ask a seat for. Null means "invite me to the next one in my areas". */
    slotId: z.string().min(1).max(40).nullable(),
    firstName: z
      .string()
      .trim()
      .min(2, "Please tell us your first name.")
      .max(40, "That name is too long.")
      .regex(/^[\p{L}][\p{L}\p{M} .'-]*$/u, "Please use letters only for your first name."),
    birthYear: z
      .number()
      .int()
      .refine((y) => ageReachedInYear(y) >= CREW_MIN_AGE, { message: "Crews are for people aged 18 and over." })
      .refine((y) => ageReachedInYear(y) <= CREW_MAX_AGE, { message: "Please check your birth year." }),
    /** Optional: only used so a woman is never the only woman at a table. */
    gender: z.enum(ids(CREW_GENDERS) as [string, ...string[]]).default("unsaid"),
    phone: z.string().transform((v, ctx) => {
      const normalized = normalizeIndianMobile(v);
      if (!normalized) {
        ctx.addIssue({ code: "custom", message: "Please enter a 10-digit Indian mobile number." });
        return z.NEVER;
      }
      return normalized;
    }),
    friendEmail: z
      .union([z.literal(""), z.string().trim().toLowerCase().email("Please check your friend's email.")])
      .optional()
      .transform((v) => (v ? v : null)),
    /** "I'm 18 or older and I agree to the crew rules." Must be ticked. */
    acceptRules: z.literal(true, { message: "Please confirm you're 18+ and agree to the crew rules." }),
    marketingOptIn: z.boolean().default(false),
  })
  .superRefine((value, ctx) => {
    const problem = quizAnswersProblem(value.answers);
    if (problem) ctx.addIssue({ code: "custom", path: ["answers"], message: problem });
  });

export type CrewJoinInput = z.input<typeof crewJoinSchema>;
export type CrewJoinData = z.output<typeof crewJoinSchema>;

/** The first readable problem in a failed parse, for showing to a person. */
export function firstIssueMessage(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Please check your answers.";
}
