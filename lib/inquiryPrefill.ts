import { InvoiceLineItem, ServiceCatalogItem } from "@/lib/types";

/** What the bride picked on the inquiry form (saved on the booking). */
export interface InquiryDetails {
  bride_hair?: boolean;
  bride_makeup?: boolean;
  party_hair?: number;
  party_makeup?: number;
}

export function hasInquiryServices(d?: InquiryDetails | null): boolean {
  return !!d && (d.bride_hair || d.bride_makeup || (d.party_hair ?? 0) > 0 || (d.party_makeup ?? 0) > 0) === true;
}

/** One-line summary for the Inquiries list, e.g. "Bridal hair + makeup · 4 hair, 3 makeup for her party". */
export function summarizeInquiry(d?: InquiryDetails | null): string {
  if (!hasInquiryServices(d)) return "";
  const bride =
    d!.bride_hair && d!.bride_makeup ? "Bridal hair + makeup" : d!.bride_hair ? "Bridal hair" : d!.bride_makeup ? "Bridal makeup" : "";
  const partyParts: string[] = [];
  if ((d!.party_hair ?? 0) > 0) partyParts.push(`${d!.party_hair} hair`);
  if ((d!.party_makeup ?? 0) > 0) partyParts.push(`${d!.party_makeup} makeup`);
  const party = partyParts.length ? `${partyParts.join(", ")} for her party` : "";
  return [bride, party].filter(Boolean).join(" · ");
}

const has = (name: string, re: RegExp) => re.test(name);

/** Best catalog match for a service, preferring names that fit all the keywords. */
function pick(catalog: ServiceCatalogItem[], all: RegExp[], none: RegExp[] = []): ServiceCatalogItem | undefined {
  return catalog.find((c) => all.every((r) => has(c.name, r)) && none.every((r) => !has(c.name, r)));
}

function line(desc: string, qty: number, match?: ServiceCatalogItem): InvoiceLineItem {
  return {
    id: crypto.randomUUID(),
    description: match?.name ?? desc,
    qty,
    rate: match ? Number(match.default_rate) : 0,
    catalog_id: match?.id ?? null,
  };
}

/**
 * Turns the bride's inquiry into starting quote lines using the stylist's own
 * service list and prices. Anything with no match is added at $0 for the
 * stylist to price. All lines stay editable.
 */
export function buildItemsFromInquiry(d: InquiryDetails, catalog: ServiceCatalogItem[]): InvoiceLineItem[] {
  const items: InvoiceLineItem[] = [];
  const bride = /bride|bridal/i;
  const party = /bridesmaid|party|guest|family/i;
  const hair = /hair/i;
  const makeup = /make-?up|mua/i;

  if (d.bride_hair && d.bride_makeup) {
    const combo = pick(catalog, [bride, hair, makeup]);
    if (combo) items.push(line("Bridal hair & makeup", 1, combo));
    else {
      items.push(line("Bridal hair", 1, pick(catalog, [bride, hair], [makeup])));
      items.push(line("Bridal makeup", 1, pick(catalog, [bride, makeup], [hair])));
    }
  } else if (d.bride_hair) {
    items.push(line("Bridal hair", 1, pick(catalog, [bride, hair], [makeup])));
  } else if (d.bride_makeup) {
    items.push(line("Bridal makeup", 1, pick(catalog, [bride, makeup], [hair])));
  }

  const ph = d.party_hair ?? 0;
  const pm = d.party_makeup ?? 0;
  if (ph > 0 && ph === pm) {
    const combo = pick(catalog, [party, hair, makeup]);
    if (combo) items.push(line("Bridesmaid hair & makeup", ph, combo));
    else {
      items.push(line("Bridesmaid hair", ph, pick(catalog, [party, hair], [makeup])));
      items.push(line("Bridesmaid makeup", pm, pick(catalog, [party, makeup], [hair])));
    }
  } else {
    if (ph > 0) items.push(line("Bridesmaid hair", ph, pick(catalog, [party, hair], [makeup])));
    if (pm > 0) items.push(line("Bridesmaid makeup", pm, pick(catalog, [party, makeup], [hair])));
  }
  return items;
}
