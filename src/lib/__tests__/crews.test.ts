import { describe, expect, it } from "vitest";
import { CREW_QUESTIONS, ageReachedInYear, youngestPossibleAge } from "@/lib/crews/quiz";
import { crewJoinSchema, normalizeIndianMobile, quizAnswersProblem } from "@/lib/crews/schema";
import { formatCrewTime } from "@/lib/crews/types";
import {
  CREW_CHECKOUT_MINUTES,
  CREW_HOLD_MINUTES,
  CREW_SEAT_PRICE_PAISE,
  checkCrewPaymentRecord,
  holdUntil,
  isHoldingSeat,
  refundDueOnCancel,
} from "@/lib/crews/rules";

const year = new Date().getFullYear();

function fullAnswers(): Record<string, string | string[]> {
  return Object.fromEntries(
    CREW_QUESTIONS.map((q) => [q.id, q.kind === "single" ? q.options[0].id : [q.options[0].id]])
  );
}

function validInput() {
  return {
    answers: fullAnswers(),
    areas: ["bandra-khar"],
    formats: ["coffee"],
    slotId: null,
    firstName: "Asha",
    birthYear: year - 27,
    gender: "woman",
    phone: "98765 43210",
    friendEmail: "",
    acceptRules: true,
    marketingOptIn: false,
  };
}

describe("crew join validation", () => {
  it("accepts a complete, honest sign-up and normalises the phone", () => {
    const parsed = crewJoinSchema.safeParse(validInput());
    expect(parsed.success).toBe(true);
    if (parsed.success) {
      expect(parsed.data.phone).toBe("+919876543210");
      expect(parsed.data.friendEmail).toBeNull();
    }
  });

  it("refuses anyone who can't be 18 this year, and implausible birth years", () => {
    expect(crewJoinSchema.safeParse({ ...validInput(), birthYear: year - 17 }).success).toBe(false);
    expect(crewJoinSchema.safeParse({ ...validInput(), birthYear: year - 18 }).success).toBe(true);
    expect(crewJoinSchema.safeParse({ ...validInput(), birthYear: 1890 }).success).toBe(false);
  });

  it("treats gender as optional, stored as \"prefer not to say\" when left out", () => {
    const { gender: _gender, ...withoutGender } = validInput();
    const parsed = crewJoinSchema.safeParse(withoutGender);
    expect(parsed.success).toBe(true);
    expect(parsed.success && parsed.data.gender).toBe("unsaid");
  });

  it("requires the rules to be accepted", () => {
    expect(crewJoinSchema.safeParse({ ...validInput(), acceptRules: false }).success).toBe(false);
  });

  it("only takes Indian mobile numbers", () => {
    expect(normalizeIndianMobile("+91 98765 43210")).toBe("+919876543210");
    expect(normalizeIndianMobile("09876543210")).toBe("+919876543210");
    expect(normalizeIndianMobile("12345 67890")).toBeNull();
    expect(normalizeIndianMobile("98765")).toBeNull();
  });

  it("refuses unknown areas, plans, genders and duplicate picks", () => {
    expect(crewJoinSchema.safeParse({ ...validInput(), areas: ["goa"] }).success).toBe(false);
    expect(crewJoinSchema.safeParse({ ...validInput(), areas: [] }).success).toBe(false);
    expect(crewJoinSchema.safeParse({ ...validInput(), formats: ["coffee", "coffee"] }).success).toBe(false);
    expect(crewJoinSchema.safeParse({ ...validInput(), gender: "robot" }).success).toBe(false);
  });

  it("checks every quiz answer against the questions we actually ask", () => {
    expect(quizAnswersProblem(fullAnswers())).toBeNull();
    const missing = fullAnswers();
    delete missing.energy;
    expect(quizAnswersProblem(missing)).toMatch(/With people you've just met/);
    expect(quizAnswersProblem({ ...fullAnswers(), talk: ["films", "food", "music"] })).not.toBeNull();
    expect(quizAnswersProblem({ ...fullAnswers(), saturday: "skydiving" })).not.toBeNull();
    expect(quizAnswersProblem({ ...fullAnswers(), salary: "lots" })).not.toBeNull();
  });

  it("checks a friend's email when one is given", () => {
    const bad = crewJoinSchema.safeParse({ ...validInput(), friendEmail: "not-an-email" });
    expect(bad.success).toBe(false);
    const good = crewJoinSchema.safeParse({ ...validInput(), friendEmail: " Ravi@Example.com " });
    expect(good.success && good.data.friendEmail).toBe("ravi@example.com");
  });
});

describe("crew ages and times", () => {
  it("uses the youngest possible age for age rules", () => {
    const sat = new Date("2027-01-09T05:30:00Z");
    expect(ageReachedInYear(2002, sat)).toBe(25);
    expect(youngestPossibleAge(2002, sat)).toBe(24);
  });

  it("shows times in Mumbai time", () => {
    expect(formatCrewTime("2027-01-09T05:30:00Z")).toBe("Sat, 9 Jan, 11:00 am");
  });
});

describe("paying for a crew seat", () => {
  const now = new Date("2027-01-04T10:00:00Z");
  const meta = { type: "CREW_SEAT", seatId: "seat_1", userId: "user_1" };

  it("holds a place a little longer than the checkout stays open", () => {
    expect(CREW_HOLD_MINUTES).toBeGreaterThan(CREW_CHECKOUT_MINUTES);
    expect(CREW_CHECKOUT_MINUTES).toBeGreaterThanOrEqual(15); // Dodo's minimum
    expect(holdUntil(now).getTime() - now.getTime()).toBe(CREW_HOLD_MINUTES * 60_000);
  });

  it("counts confirmed seats and live holds against a Saturday's places, not lapsed ones", () => {
    const later = new Date(now.getTime() + 60_000);
    const earlier = new Date(now.getTime() - 60_000);
    expect(isHoldingSeat({ status: "CONFIRMED", holdExpiresAt: null }, now)).toBe(true);
    expect(isHoldingSeat({ status: "REQUESTED", holdExpiresAt: null }, now)).toBe(true);
    expect(isHoldingSeat({ status: "HELD", holdExpiresAt: later }, now)).toBe(true);
    expect(isHoldingSeat({ status: "HELD", holdExpiresAt: earlier }, now)).toBe(false);
    expect(isHoldingSeat({ status: "HELD", holdExpiresAt: null }, now)).toBe(false);
    expect(isHoldingSeat({ status: "CANCELLED", holdExpiresAt: later }, now)).toBe(false);
  });

  it("refunds a freed seat only 48 hours or more before the Saturday", () => {
    const hours = (h: number) => new Date(now.getTime() + h * 3_600_000);
    expect(refundDueOnCancel(hours(48), now)).toBe(true);
    expect(refundDueOnCancel(hours(200), now)).toBe(true);
    expect(refundDueOnCancel(hours(47.9), now)).toBe(false);
  });

  it("accepts only a succeeded rupee payment of the full price, for a crew seat", () => {
    const paid = { status: "succeeded", total_amount: CREW_SEAT_PRICE_PAISE, currency: "INR", metadata: meta };
    expect(CREW_SEAT_PRICE_PAISE).toBe(149_900);
    expect(checkCrewPaymentRecord(paid)).toEqual({ ok: true, seatId: "seat_1", userId: "user_1" });
    expect(checkCrewPaymentRecord({ ...paid, metadata: { ...meta, type: "BOOKING" } })).toEqual({ ok: false, reason: "not_crew" });
    expect(checkCrewPaymentRecord({ ...paid, metadata: null })).toEqual({ ok: false, reason: "not_crew" });
    expect(checkCrewPaymentRecord({ ...paid, status: "processing" })).toMatchObject({ ok: false, reason: "pending" });
    expect(checkCrewPaymentRecord({ ...paid, status: "failed" })).toMatchObject({ ok: false, reason: "failed" });
    expect(checkCrewPaymentRecord({ ...paid, status: "cancelled" })).toMatchObject({ ok: false, reason: "failed" });
    expect(checkCrewPaymentRecord({ ...paid, total_amount: 99_900 })).toMatchObject({ ok: false, reason: "wrong_amount" });
    expect(checkCrewPaymentRecord({ ...paid, currency: "USD" })).toMatchObject({ ok: false, reason: "wrong_amount" });
  });
});
