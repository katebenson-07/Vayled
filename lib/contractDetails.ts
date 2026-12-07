import { ContractSection } from "./types";
import { DEFAULT_SECTIONS } from "./contractSections";

/** What the stylist types once in Settings > Contract. It is typed into the contract wording. */
export interface ContractDetails {
  legal_name: string; // name or business name on the contract (falls back to studio name)
  address: string; // business address / city and state
  governing_law: string; // e.g. "the State of Rhode Island"
  balance_due_days: number; // balance due this many days before the wedding
  headcount_days: number; // final head count due this many days before
  cancel_days: number; // within this many days of the wedding the full total is due
  preview_weeks: number; // preview at least this many weeks before
  reschedule_months: number; // deposit can move to a new date within this many months
  payment_methods: string; // e.g. "Venmo @name, Zelle, card, or check"
  hourly_rate: string; // late-arrival rate, e.g. "$75"
  travel_policy: string; // e.g. "Travel beyond 30 miles is $1 per mile."
  photo_release: boolean;
  extra_terms: string; // anything else, added as "Additional Terms"
  signature_name: string; // typed signature
  signature_authorized: boolean;
}

export const DEFAULT_CONTRACT_DETAILS: ContractDetails = {
  legal_name: "",
  address: "",
  governing_law: "",
  balance_due_days: 7,
  headcount_days: 30,
  cancel_days: 30,
  preview_weeks: 4,
  reschedule_months: 12,
  payment_methods: "",
  hourly_rate: "",
  travel_policy: "",
  photo_release: true,
  extra_terms: "",
  signature_name: "",
  signature_authorized: false,
};

export function mergeDetails(raw: unknown): ContractDetails {
  return { ...DEFAULT_CONTRACT_DETAILS, ...((raw as Partial<ContractDetails>) ?? {}) };
}

const WORDS: Record<number, string> = { 1: "one", 2: "two", 3: "three", 4: "four", 5: "five", 6: "six", 8: "eight" };

function rep(text: string, from: string, to: string) {
  return text.split(from).join(to);
}

/**
 * Builds the contract sections with the stylist's own details typed in.
 * Merge fields such as {{bride_name}} stay in place and are filled per bride.
 */
export function buildContractSections(d: ContractDetails): ContractSection[] {
  const out: ContractSection[] = [];

  for (const base of DEFAULT_SECTIONS) {
    if (base.heading === "Photography Release" && !d.photo_release) continue;
    let b = base.body;

    if (base.heading === "Parties & Event") {
      const who = d.legal_name.trim() || "{{studio_name}}";
      b = rep(b, '{{studio_name}} (the "Stylist")', `${who}${d.address.trim() ? `, located at ${d.address.trim()}` : ""} (the "Stylist")`);
    }
    if (base.heading === "Preview Session") {
      b = rep(b, "at least four weeks before", `at least ${WORDS[d.preview_weeks] ?? d.preview_weeks} weeks before`);
    }
    b = rep(b, "at least 30 days before the Event", `at least ${d.headcount_days} days before the Event`);
    if (base.heading === "Location, Travel & Access" && d.travel_policy.trim()) {
      b += `\n\nTravel policy: ${d.travel_policy.trim()}`;
    }
    if (base.heading === "Payment") {
      b = rep(b, "due at least 7 days before the event", `due at least ${d.balance_due_days} days before the event`);
      if (d.payment_methods.trim()) {
        b = rep(b, "Payments are accepted by the methods listed on the invoice.", `Payments are accepted by: ${d.payment_methods.trim()}.`);
      }
    }
    if (base.heading === "Cancellation") {
      b = rep(b, "more than 30 days before the Event", `more than ${d.cancel_days} days before the Event`);
      b = rep(b, "30 days or fewer before the Event", `${d.cancel_days} days or fewer before the Event`);
    }
    if (base.heading === "Postponement & Date Changes") {
      b = rep(b, "within 12 months", `within ${d.reschedule_months} months`);
    }
    if (base.heading === "Delays & Late Arrival" && d.hourly_rate.trim()) {
      b = rep(b, "at the Stylist's hourly rate", `at the Stylist's rate of ${d.hourly_rate.trim()} per hour`);
    }
    if (base.heading === "Amendments & Governing Law" && d.governing_law.trim()) {
      b = rep(b, "the laws of the state in which {{studio_name}} is located", `the laws of ${d.governing_law.trim()}`);
    }
    if (base.heading === "Entire Agreement" && d.extra_terms.trim()) {
      out.push({ id: crypto.randomUUID(), heading: "Additional Terms", body: d.extra_terms.trim() });
    }
    out.push({ id: crypto.randomUUID(), heading: base.heading, body: b });
  }
  return out;
}
