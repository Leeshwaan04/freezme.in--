import { describe, expect, it } from "vitest";
import { CREW_QUESTIONS, ageReachedInYear, youngestPossibleAge } from "@/lib/crews/quiz";
import { crewJoinSchema, normalizeIndianMobile, quizAnswersProblem } from "@/lib/crews/schema";
import { formatCrewTime } from "@/lib/crews/types";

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
