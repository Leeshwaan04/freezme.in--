/**
 * Freezme Crews: what the join quiz asks and the choices it offers.
 *
 * Browser-safe (no server imports): the /join flow renders these and the API validates
 * against the same lists, so a question or option exists in exactly one place.
 * Matching is done by fixed rules over these answers. There is no AI.
 */

export interface CrewChoice {
  id: string;
  label: string;
  /** One short line shown under the label. Optional. */
  note?: string;
}

export interface CrewQuestion {
  id: string;
  prompt: string;
  /** "single": pick one. "multi": pick between 1 and `max`. */
  kind: "single" | "multi";
  max?: number;
  options: readonly CrewChoice[];
}

export const CREW_QUESTIONS: readonly CrewQuestion[] = [
  {
    id: "saturday",
    prompt: "Your ideal Saturday afternoon is…",
    kind: "single",
    options: [
      { id: "slow", label: "A slow coffee and a long chat" },
      { id: "loud", label: "Something loud and a little competitive" },
      { id: "new", label: "Trying something I've never done" },
      { id: "mix", label: "A bit of everything" },
    ],
  },
  {
    id: "energy",
    prompt: "With people you've just met, you usually…",
    kind: "single",
    options: [
      { id: "starter", label: "Start the conversation" },
      { id: "listener", label: "Listen first, then join in" },
      { id: "depends", label: "Depends on the vibe" },
    ],
  },
  {
    id: "talk",
    prompt: "Pick up to two things you could talk about for an hour",
    kind: "multi",
    max: 2,
    options: [
      { id: "films", label: "Films and shows" },
      { id: "food", label: "Food" },
      { id: "travel", label: "Travel" },
      { id: "work", label: "Work and big ideas" },
      { id: "music", label: "Music" },
      { id: "sport", label: "Sport and fitness" },
      { id: "books", label: "Books" },
      { id: "city", label: "Mumbai itself" },
    ],
  },
  {
    id: "humour",
    prompt: "Your sense of humour is…",
    kind: "single",
    options: [
      { id: "dry", label: "Dry" },
      { id: "silly", label: "Silly" },
      { id: "sarcastic", label: "Sarcastic" },
      { id: "gentle", label: "Gentle" },
    ],
  },
  {
    id: "language",
    prompt: "You're most at ease chatting in…",
    kind: "single",
    options: [
      { id: "english", label: "English" },
      { id: "hinglish", label: "Hinglish" },
      { id: "hindi", label: "Hindi" },
      { id: "marathi", label: "Marathi" },
      { id: "any", label: "Any of these" },
    ],
  },
  {
    id: "planning",
    prompt: "Your weekend plans are usually…",
    kind: "single",
    options: [
      { id: "ahead", label: "Made a week ahead" },
      { id: "morning", label: "Made that morning" },
      { id: "between", label: "Somewhere in between" },
    ],
  },
  {
    id: "drinks",
    prompt: "A drink with the crew?",
    kind: "single",
    options: [
      { id: "yes", label: "Yes, happily" },
      { id: "soft", label: "Soft drinks for me" },
      { id: "either", label: "Either is fine" },
    ],
  },
];

/** Areas we group crews by. Each crew meets in one area. */
export const CREW_AREAS: readonly CrewChoice[] = [
  { id: "bandra-khar", label: "Bandra–Khar" },
  { id: "lower-parel-worli", label: "Lower Parel–Worli" },
  { id: "bkc", label: "BKC" },
  { id: "andheri-juhu", label: "Andheri–Juhu" },
  { id: "south-mumbai", label: "South Mumbai" },
  { id: "powai", label: "Powai" },
];

/** What a crew does. Guests pay the venue directly for their own order or ticket. */
export const CREW_FORMATS: readonly CrewChoice[] = [
  { id: "coffee", label: "Coffee and conversation", note: "A café table, late morning" },
  { id: "comedy", label: "Live comedy", note: "A stand-up show, then a bite" },
  { id: "karting", label: "Go-karting and games", note: "A few races, loud and silly" },
  { id: "film", label: "Film club", note: "A film, then coffee to argue about it" },
  { id: "rooftop", label: "Rooftop sunset", note: "Golden-hour drinks, 25+ only" },
];

export const CREW_GENDERS: readonly CrewChoice[] = [
  { id: "woman", label: "Woman" },
  { id: "man", label: "Man" },
  { id: "non-binary", label: "Non-binary" },
  { id: "unsaid", label: "Prefer not to say" },
];

/** Formats where alcohol is likely, so every guest must be at least this old. */
export const CREW_DRINKS_MIN_AGE = 25;
export const CREW_MIN_AGE = 18;
/** Upper bound on birth years we accept, to catch typos such as 1890. */
export const CREW_MAX_AGE = 80;

export function labelFor(list: readonly CrewChoice[], id: string): string {
  return list.find((c) => c.id === id)?.label ?? id;
}

/**
 * We ask only for a birth year, so a person's exact age is unknown. Joining needs the age
 * they reach this year to be 18+ plus their own "I'm 18 or older" confirmation; an age rule
 * on a slot (25+ where drinks are likely) uses the youngest they could be on that date.
 */
export function ageReachedInYear(birthYear: number, onDate: Date = new Date()): number {
  return onDate.getFullYear() - birthYear;
}

export function youngestPossibleAge(birthYear: number, onDate: Date = new Date()): number {
  return onDate.getFullYear() - birthYear - 1;
}
