import { addDays, format, parseISO } from "date-fns";

/** Turns a set of picked days (yyyy-MM-dd) into the fewest start/end ranges, merging days that touch. */
export function daysToRanges(keys: string[]): { start: string; end: string }[] {
  const sorted = Array.from(new Set(keys)).sort();
  const ranges: { start: string; end: string }[] = [];
  for (const k of sorted) {
    const last = ranges[ranges.length - 1];
    if (last && format(addDays(parseISO(last.end), 1), "yyyy-MM-dd") === k) last.end = k;
    else ranges.push({ start: k, end: k });
  }
  return ranges;
}
