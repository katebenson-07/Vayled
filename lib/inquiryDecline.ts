/** Reasons a stylist can decline an inquiry, each with the polite email that goes with it. */
export const INQUIRY_DECLINE_REASONS = [
  { code: "date_taken", label: "Date is already booked", template: "Inquiry declined: Date unavailable" },
  { code: "unavailable", label: "I'm unavailable that date", template: "Inquiry declined: Date unavailable" },
  { code: "area", label: "Outside my service area", template: "Inquiry declined: Outside service area" },
  { code: "not_fit", label: "Not the right fit", template: "Inquiry declined: Not a fit" },
  { code: "other", label: "Something else", template: "Inquiry declined: Not a fit" },
] as const;

export type InquiryDeclineCode = (typeof INQUIRY_DECLINE_REASONS)[number]["code"];
