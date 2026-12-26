/**
 * How stored mood ids are shown to people. The ids stay as they are in the database and in URLs;
 * only the visible wording changes. "date-night" reads as dating, and Freezme is for group outings.
 */
const MOOD_TAG_LABELS: Record<string, string> = {
  "date-night": "evening-out",
};

/** A mood id as a short tag, e.g. "date-night" -> "evening-out". */
export function moodTagLabel(id: string): string {
  return MOOD_TAG_LABELS[id] ?? id;
}
