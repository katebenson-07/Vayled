/**
 * Why a bride declined a quote. She taps one of these on the public quote page;
 * it is stored in the quote's decline_reason text as "[code] her note", so no
 * database change is needed. Each reason maps to the follow-up email template
 * (see lib/emailTemplates.ts) that fits it best.
 */
export const DECLINE_REASONS = [
  { code: "other_stylist", label: "I found another stylist", template: "Declined: Found another stylist" },
  { code: "pricing", label: "The pricing is above my budget", template: "Declined: Pricing" },
  { code: "services", label: "The services aren't what I wanted", template: "Declined: Services not a fit" },
  { code: "date", label: "My date or plans changed", template: "Declined: Date or plans changed" },
  { code: "more_time", label: "I need more time to decide", template: "Declined: Needs more time" },
  { code: "other", label: "Something else", template: "Quote declined follow-up" },
] as const;

export type DeclineCode = (typeof DECLINE_REASONS)[number]["code"];

export function encodeDecline(code: DeclineCode | "", note: string): string {
  const n = note.trim();
  return code ? `[${code}]${n ? " " + n : ""}` : n;
}

export function parseDecline(raw: string | null | undefined): {
  code: DeclineCode | null;
  label: string | null;
  note: string;
  template: string;
} {
  const text = (raw ?? "").trim();
  const m = /^\[([a-z_]+)\]\s*([\s\S]*)$/.exec(text);
  const found = m ? DECLINE_REASONS.find((r) => r.code === m[1]) : undefined;
  if (!found) return { code: null, label: null, note: text, template: "Quote declined follow-up" };
  return { code: found.code, label: found.label, note: m![2].trim(), template: found.template };
}

/** One readable line for lists, reminders and emails. */
export function declineSummary(raw: string | null | undefined): string {
  const d = parseDecline(raw);
  if (d.label && d.note) return `${d.label}. "${d.note}"`;
  if (d.label) return d.label;
  return d.note ? `"${d.note}"` : "";
}
