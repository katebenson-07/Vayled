import { ContractSection } from "./types";

const ROMAN_TABLE: [number, string][] = [
  [1000, "M"],
  [900, "CM"],
  [500, "D"],
  [400, "CD"],
  [100, "C"],
  [90, "XC"],
  [50, "L"],
  [40, "XL"],
  [10, "X"],
  [9, "IX"],
  [5, "V"],
  [4, "IV"],
  [1, "I"],
];

export function toRoman(num: number): string {
  let n = num;
  let out = "";
  for (const [value, symbol] of ROMAN_TABLE) {
    while (n >= value) {
      out += symbol;
      n -= value;
    }
  }
  return out || "I";
}

/**
 * The starter contract, split into one editable card per section. Headings
 * are auto-numbered by position — no roman numerals to type or keep in sync.
 */
export const DEFAULT_SECTIONS: Omit<ContractSection, "id">[] = [
  {
    heading: "Parties & Event",
    body: `This Agreement is made on {{today}} between {{studio_name}} (the "Stylist") and {{bride_name}} (the "Client") for hair and makeup services for the wedding taking place on {{wedding_date}} at {{venue}} (the "Event").

Contact for the Client: {{contact_email}}, {{contact_phone}}`,
  },
  {
    heading: "Services",
    body: `The Stylist will provide professional bridal hair and makeup services for the Client and for the members of the wedding party listed on the quote and invoice. The services, number of people, and prices are those shown on the quote or invoice attached to or issued with this Agreement.

- Bridal services: Hair and makeup application for the Client on the wedding day, including consultation, preparation, styling, and finishing touches.
- Wedding party services: Hair and/or makeup for bridesmaids, mothers, and other guests, as listed on the quote.
- Touch-ups: The Stylist may provide a touch-up kit or brief touch-ups, as agreed in writing.
- Additional services: Any service or person not on the quote must be agreed in writing and may be subject to availability and an added charge.`,
  },
  {
    heading: "Preview Session",
    body: `Preview: A preview session is where the Client and the Stylist plan and test the wedding day look. It is scheduled at a time agreed by both parties, ideally at least four weeks before the Event.

Preparation: The Client should arrive with clean, dry hair, a moisturized face, inspiration photos, a photo of the dress, and any veil or accessories planned for the wedding day.

Changes: Look changes requested after the preview are accepted where time and products allow. Substantial changes made on the wedding day may affect the timeline.`,
  },
  {
    heading: "Wedding Party & Head Count",
    body: `Final head count: The Client will confirm the final list of people and services at least 30 days before the Event.

Additions: Additions after that date depend on the Stylist's availability and may include an added fee, and may require additional stylists.

Reductions: Removing people or services after the contract is signed does not reduce the contract total unless the Stylist agrees in writing, because time was reserved for them.

Individual payment: Unless agreed otherwise, the Client is responsible for payment for the entire wedding party.`,
  },
  {
    heading: "Schedule & Timeline",
    body: `Timeline: The Stylist and the Client will agree on a timeline for the wedding morning. The Stylist will arrange the order and timing of services so the entire party is ready at the agreed "ready by" time.

Punctuality: The Stylist and team will arrive on time at the agreed location. Everyone receiving services must be present, prepared, and ready to begin at their scheduled time.

Time allowances: Services take a set amount of time per person. If people arrive late, or the schedule is shortened, the Stylist will do their best to complete services but may need to simplify styles to stay on schedule.`,
  },
  {
    heading: "Location, Travel & Access",
    body: `Location: The Client will give the full address of the getting-ready location, including the room or suite, parking, and any access instructions, at least 30 days before the Event.

Workspace: The Client will provide a clean, well-lit area with access to a power outlet, a mirror, and enough seating, near natural light where possible.

Travel: Travel, parking, and lodging costs, where applicable, will be quoted in writing and added to the contract total. Early-morning starts may include an added fee.`,
  },
  {
    heading: "Payment",
    body: `In consideration of the services provided by the Stylist for {{bride_name}}'s wedding on {{wedding_date}} at {{venue}}, the Client agrees to the following payment terms:

- Contract total: {{contract_total}}
- Booking Deposit: {{deposit_amount}}, due upon signing this contract.
- Remaining Balance: {{balance_due}}, due at least 7 days before the event.

The Event date is reserved only once this contract is signed and the deposit is received. Payments are accepted by the methods listed on the invoice. If the remaining balance is not received by the due date, the Stylist may treat the booking as cancelled under the Cancellation section.`,
  },
  {
    heading: "Cancellation",
    body: `By the Client:
- The booking deposit is non-refundable, as it reserves the Stylist's time and turns away other bookings.
- Cancellation more than 30 days before the Event: the deposit is forfeited and no further payment is due.
- Cancellation 30 days or fewer before the Event: the full contract total is due.
- Cancellations must be made in writing.

By the Stylist:
- {{studio_name}} may cancel the Agreement only for unforeseen circumstances such as illness or emergency. In that case, all payments made will be refunded in full, and the Stylist will make reasonable efforts to refer the Client to a qualified replacement.`,
  },
  {
    heading: "Postponement & Date Changes",
    body: `If the Client changes the Event date, the Client must tell the Stylist in writing as soon as possible.

- The deposit may be applied once to a new date within 12 months, if the Stylist is available on that date.
- If the Stylist is not available on the new date, the Client may choose another date, or cancel under the Cancellation section.
- A change of date does not waive the payment terms; a new balance due date will be set from the new Event date.`,
  },
  {
    heading: "Refund Policy",
    body: `- If {{studio_name}} cannot provide the services because of illness, emergency, or other unforeseen circumstances, all payments made by the Client will be refunded.
- If the Client cancels, no refunds are provided except as stated in the Cancellation section.
- Payments for services already performed, such as the preview, are non-refundable.`,
  },
  {
    heading: "Stylist Illness & Substitutes",
    body: `If the lead Stylist cannot attend because of illness or emergency, {{studio_name}} will make reasonable efforts to provide a qualified replacement of similar skill. If a replacement cannot be found, the Stylist will refund all payments as stated in the Refund Policy. The Stylist is not responsible for other costs the Client may have incurred.`,
  },
  {
    heading: "Client Responsibilities",
    body: `Communication: The Client will communicate preferences and any changes clearly and promptly, and will respond to requests for information in a timely way.

Preparation: Everyone receiving hair services should arrive with clean, dry hair without product. Everyone receiving makeup should arrive with a clean, moisturized face. People should wear a button-up or zip-front top.

Party coordination: The Client is responsible for making sure the wedding party knows their scheduled times and is ready.

Decisions: The final look is subject to the Client's approval on the wedding day. Any adjustments should be requested promptly.`,
  },
  {
    heading: "Health, Allergies & Safety",
    body: `Disclosure: The Client will tell the Stylist about any allergies, skin conditions, sensitivities, medications, or scalp conditions for the Client and the wedding party before the preview. A patch test is available upon request.

Illness: The Stylist may decline or reschedule services for anyone who is visibly ill, has an infection, or has a contagious condition, to protect everyone's health.

Sanitation: The Stylist and team will use clean and sanitized tools and brushes, and follow professional sanitation standards.`,
  },
  {
    heading: "Delays & Late Arrival",
    body: `If the Client or wedding party members are late, or the schedule changes on the day, the Stylist will do their best to complete all services but may need to shorten or simplify services to avoid affecting later appointments. No refund is given for services shortened due to lateness. If the delay is significant, additional time may be charged at the Stylist's hourly rate.`,
  },
  {
    heading: "Photography Release",
    body: `The Client agrees that the Stylist may use photographs of the completed hair and makeup for promotional purposes, including the Stylist's portfolio, website, and social media, unless declined below.

- [ ] I do not consent to the use of my wedding photos for the Stylist's promotional purposes.`,
  },
  {
    heading: "Limitation of Liability",
    body: `The Stylist uses professional, high-quality products. The Stylist is not responsible for allergic or adverse reactions that were not disclosed beforehand, or for results affected by the Client's hair condition, prior treatments, weather, or humidity. To the extent allowed by law, the Stylist's total liability under this Agreement will not exceed the amount paid by the Client.`,
  },
  {
    heading: "Force Majeure",
    body: `Neither party is responsible for failure to perform because of events beyond their reasonable control, including severe weather, natural disasters, government orders, venue closures, public health restrictions, or travel disruptions. The parties will work in good faith to reschedule or adjust the services. If the services cannot be provided, the Stylist will refund payments for services not performed, minus any non-recoverable costs already incurred.`,
  },
  {
    heading: "Amendments & Governing Law",
    body: `Amendments: Any change to this Agreement must be made in writing and agreed to by both parties.

Governing law: This Agreement is governed by the laws of the state in which {{studio_name}} is located.`,
  },
  {
    heading: "Entire Agreement",
    body: `This Agreement, including the attached quote and invoice, is the entire understanding between {{studio_name}} (the "Stylist") and {{bride_name}} (the "Client") regarding the hair and makeup services for the wedding event scheduled on {{wedding_date}}. It replaces any earlier discussions or agreements, whether oral or written.

If any part of this Agreement is found to be invalid or unenforceable, the rest remains in full force.

Both parties had the opportunity to seek independent legal advice before signing, and enter this Agreement freely.

The parties consent to the use of electronic communication and electronic signatures, including a typed name, which are valid and binding.`,
  },
];

// The original single-service (hair only) starter, kept so nothing referencing it breaks.
export const LEGACY_HAIR_SECTIONS: Omit<ContractSection, "id">[] = [
  {
    heading: "Hair Services",
    body: `The Hair stylist, {{studio_name}}, will provide hair services for the Client and bridal party members as outlined below:

- Bridal Hair: {{studio_name}} will provide professional hair styling for the bride on the wedding day. This includes consultation, hair preparation, and touch ups.
- Bridal Party: Hair styles may be extended to the bridal party, as specified by the Client. {{studio_name}} will provide hair styling for bridesmaids, mothers, or other individuals as agreed upon.`,
  },
  {
    heading: "Hair Stylist Responsibilities",
    body: `Consultation and Bridal Preview: {{studio_name}} will conduct an initial consultation with the Client to discuss hair preferences, style, and the overall vision for the wedding day look. If requested, a bridal preview session will be scheduled to ensure the Client's satisfaction and to finalize the hair design.

Timeliness: {{studio_name}} and team will arrive punctually at the agreed-upon location on the wedding day. Hair services will be completed efficiently to adhere to the scheduled timeline, allowing the bridal party to proceed with other preparations.

Sanitation and Hygiene: {{studio_name}} and team will adhere to stringent hygiene and sanitation standards, including the use of clean and sanitized tools, brushes, and products.

Touch-up Kit: {{studio_name}} and team may provide a touch-up kit, including essential hair products for minor touch-ups during the event.`,
  },
  {
    heading: "Client's Responsibilities",
    body: `Consultation and Communication: The Client will actively participate in the initial consultation with {{studio_name}}. This includes openly discussing hair preferences, style, and any specific requirements for the wedding day look. Timely communication with {{studio_name}} is crucial for a successful collaboration.

Timeliness: The Client and the bridal party members will be prepared and available for hair styling at the agreed-upon time. Punctuality ensures that hair services are completed within the designated timeframe, allowing for a smooth and stress-free preparation process.

Payment Adherence: The Client agrees to adhere to the payment schedule outlined in the Payment section. All payments must be made as specified to secure the Hair stylist services.

Allergies and Sensitivities: The Client will disclose any known allergies or skin sensitivities to the hair stylist during the initial consultation. This information is vital to ensure the selection of suitable hair products and to conduct a patch test, if necessary.

Final Decisions: The Client acknowledges that the final hair style is subject to their approval on the wedding day. Any adjustments or changes should be communicated clearly to the hair stylist to achieve the desired outcome.

Communication of Changes: In the event of any changes to the agreed-upon schedule or hair requirements, the Client will promptly inform the Hair stylist to accommodate adjustments as needed.`,
  },
  {
    heading: "Payment",
    body: `In consideration of the hair services provided by the Hair Stylist for {{bride_name}}'s wedding on {{wedding_date}} at {{venue}}, the Client agrees to the following payment terms:

- Contract total: {{contract_total}}
- Booking Deposit: {{deposit_amount}}, due upon signing this contract.
- Remaining Balance: {{balance_due}}, due at least 7 days before the event.
- Payments can be made via Venmo @katebensonbeauty or via invoice.
- All payments are non-refundable.`,
  },
  {
    heading: "Cancellation",
    body: `In the event of cancellation by the Client:
- The booking deposit is non-refundable.
- Cancellations made less than 30 days before the event will result in the full payment of the agreed-upon balance.

In the event of cancellation by the hair stylist:
- {{studio_name}} reserves the right to cancel the Contract in case of unforeseen circumstances. In such cases, a full refund of any payments made will be issued to the client.`,
  },
  {
    heading: "Refund Policy",
    body: `{{studio_name}}'s refund policy is as follows:
- If {{studio_name}} is unable to fulfill the hair styles due to unforeseen circumstances, {{studio_name}} will refund all payments made by the Client.
- If the Client cancels the contract, as outlined in the Cancellation section, refunds will not be provided, and any payments made are non-refundable.`,
  },
  {
    heading: "Liability",
    body: `{{studio_name}} is not responsible for any allergic reactions or adverse skin reactions that may occur as a result of hair styling. The Hair stylist will use professional, high-quality products and conduct a patch test upon request. The Client acknowledges any known allergies or sensitivities and agrees to communicate them to the Hair stylist.`,
  },
  {
    heading: "Photography Release",
    body: `The Client agrees that the hair stylist may use photographs of the completed hair style for promotional purposes, including but not limited to the artist's portfolio and social media, unless declined below.

- [ ] I do not consent to the use of my wedding photos for the Hair Stylist's promotional purposes.`,
  },
  {
    heading: "Amendments",
    body: `Any changes or amendments to this Contract must be made in writing and agreed upon by both Parties.`,
  },
  {
    heading: "Governing Law",
    body: `This Contract shall be governed by and construed in accordance with the laws of Newport, RI.`,
  },
  {
    heading: "Entire Agreement",
    body: `This contract, including all its attachments, represents the entire understanding and agreement between {{studio_name}}, hereinafter referred to as the "Hair stylist," and {{bride_name}}, hereinafter referred to as the "Client," regarding the hair services for the wedding event scheduled on {{wedding_date}}.

Both Parties acknowledge and agree that any prior understandings, representations, discussions, or agreements, whether oral or written, related to the subject matter herein are fully replaced and superseded by this Contract. Any alterations or amendments to this Contract must be made in writing and be mutually executed by both Parties.

In the event of any conflicts, contradictions, or discrepancies between the terms of this Contract and any other documents, emails, or verbal exchanges between the parties, this written Contract shall take precedence, except where explicitly and expressly stated otherwise in writing.

Both parties, the Client and the Hair stylist, acknowledge that they have had the opportunity to seek independent legal counsel before entering into this Contract. They understand the legal implications of this Contract and willingly commit to it without duress, coercion, misrepresentation, or undue influence.

If any provision or portion of this Contract is deemed invalid, illegal, or unenforceable by a court of competent jurisdiction, the remaining provisions shall remain in full force and effect to the extent permitted by law.

Both the Client and the Hair stylist consent to the use of electronic communication, including email, for the purpose of exchanging information, updates, and documents related to this Contract. Such electronic communication shall be deemed valid and binding.`,
  },
];

export function freshDefaultSections(): ContractSection[] {
  return DEFAULT_SECTIONS.map((s) => ({ ...s, id: crypto.randomUUID() }));
}

const HEADING_RE = /^([IVXLCDM]+)\.\s+(.+)$/;

/**
 * Converts an old single-blob template body (the format used before section
 * cards existed) into a sections array, so nothing anyone already wrote gets
 * lost. Any text before the first recognized heading becomes an
 * "Introduction" section rather than being dropped.
 */
export function parseLegacyBody(body: string): ContractSection[] {
  const blocks = body.split(/\n\s*\n/).map((b) => b.trim()).filter(Boolean);
  const sections: { heading: string; bodyLines: string[] }[] = [];
  let intro: string[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    const isHeading = lines.length === 1 && HEADING_RE.test(lines[0].trim());
    if (isHeading) {
      const match = HEADING_RE.exec(lines[0].trim())!;
      sections.push({ heading: match[2], bodyLines: [] });
      continue;
    }
    if (sections.length === 0) {
      intro.push(block);
    } else {
      sections[sections.length - 1].bodyLines.push(block);
    }
  }

  const result: ContractSection[] = [];
  if (intro.length > 0) {
    result.push({ id: crypto.randomUUID(), heading: "Introduction", body: intro.join("\n\n") });
  }
  for (const s of sections) {
    result.push({ id: crypto.randomUUID(), heading: s.heading, body: s.bodyLines.join("\n\n") });
  }
  return result;
}
