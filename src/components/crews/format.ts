import { formatCrewTime } from "@/lib/crews/types";

/** formatCrewTime split into its day ("Sat, 2 Jan") and time ("11:00 am"), for two-line layouts. */
export function splitCrewTime(iso: string): { day: string; time: string } {
  const label = formatCrewTime(iso);
  const cut = label.lastIndexOf(", ");
  return cut === -1 ? { day: label, time: "" } : { day: label.slice(0, cut), time: label.slice(cut + 2) };
}

/** Keeps "Bandra–Khar" on one line: a word joiner on each side of the dash stops the break. */
export function keepTogether(label: string): string {
  return label.replace(/–/g, "\u2060–\u2060");
}

/** "Bandra–Khar", "Bandra–Khar and BKC", "Bandra–Khar, BKC and Powai". */
export function joinLabels(labels: readonly string[]): string {
  const kept = labels.map(keepTogether);
  if (kept.length <= 1) return kept[0] ?? "";
  return `${kept.slice(0, -1).join(", ")} and ${kept[kept.length - 1]}`;
}
