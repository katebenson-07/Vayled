"use client";

import { ContractDetails, DEFAULT_CONTRACT_DETAILS, mergeDetails } from "@/lib/contractDetails";
import { declineSummary } from "@/lib/declineReasons";
import { useEffect, useRef, useState } from "react";
import { useParams } from "next/navigation";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import BookingTabs from "@/components/BookingTabs";
import ContractDocument, { ContractSectionHeading } from "@/components/ContractDocument";
import ContractLetterhead from "@/components/ContractLetterhead";
import ContractSignatureBlock from "@/components/ContractSignatureBlock";
import ContractFooter from "@/components/ContractFooter";
import { supabase } from "@/lib/supabaseClient";
import {
  Booking,
  Client,
  ContractClause,
  ContractSection,
  ContractTemplate,
  InvoiceLineItem,
  Payment,
  ServiceCatalogItem,
} from "@/lib/types";
import { lineItemsSubtotal, round2 } from "@/lib/invoice";
import { buildItemsFromInquiry, hasInquiryServices } from "@/lib/inquiryPrefill";
import { buildMergeContext, applyTemplateWithMarkers } from "@/lib/merge";
import { toRoman, parseLegacyBody } from "@/lib/contractSections";
import { brandedEmail, emailButton, esc, emailParagraph, emailRows, emailSectionTitle } from "@/lib/emailHtml";
import { format, parseISO } from "date-fns";

interface SentQuote {
  id: string;
  token: string;
  status: "sent" | "accepted" | "declined" | "withdrawn";
  sent_to: string | null;
  sent_at: string;
  responded_at: string | null;
  signed_name: string | null;
  decline_reason: string | null;
}

function ContractContent() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [items, setItems] = useState<InvoiceLineItem[]>([]);
  const [catalog, setCatalog] = useState<ServiceCatalogItem[]>([]);
  const [defaultDepositPercent, setDefaultDepositPercent] = useState(25);
  const [savingItems, setSavingItems] = useState(false);
  const [itemsSaved, setItemsSaved] = useState(false);
  const [quote, setQuote] = useState<SentQuote | null>(null);
  const [quoteEmail, setQuoteEmail] = useState("");
  const [quoteNote, setQuoteNote] = useState("");
  const [sendingQuote, setSendingQuote] = useState(false);
  const [quoteMsg, setQuoteMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [booking, setBooking] = useState<Booking | null>(null);
  const [client, setClient] = useState<Client | null>(null);
  const [template, setTemplate] = useState<ContractTemplate | null>(null);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [studioName, setStudioName] = useState<string | null>(null);
  const [contractDetails, setContractDetails] = useState<ContractDetails>(DEFAULT_CONTRACT_DETAILS);
  const [loading, setLoading] = useState(true);

  // Contract Details quick-fill panel — lets the stylist enter/correct the
  // bride's name, wedding date, venue, and invoice figures right from the
  // contract screen instead of hopping to the client/booking pages first.
  const [brideNameInput, setBrideNameInput] = useState("");
  const [weddingDateInput, setWeddingDateInput] = useState("");
  const [venueInput, setVenueInput] = useState("");
  const [contractTotalInput, setContractTotalInput] = useState("");
  const [depositInput, setDepositInput] = useState("");
  const [savingDetails, setSavingDetails] = useState(false);
  const [detailsSaved, setDetailsSaved] = useState(false);

  async function load() {
    const { data: bookingData } = await supabase.from("bookings").select("*").eq("id", bookingId).single();
    setBooking(bookingData as Booking);
    if (bookingData) {
      const { data: clientData } = await supabase
        .from("clients")
        .select("*")
        .eq("id", (bookingData as Booking).client_id)
        .single();
      setClient(clientData as Client);
    }
    const { data: paymentData } = await supabase.from("payments").select("*").eq("booking_id", bookingId);
    setPayments((paymentData as Payment[]) ?? []);
    const { data: templateData } = await supabase.from("contract_templates").select("*").maybeSingle();
    setTemplate(templateData as ContractTemplate);
    const { data: userData } = await supabase.auth.getUser();
    if (userData.user) {
      const { data: profileData } = await supabase
        .from("studio_settings")
        .select("studio_name, default_deposit_percent, contract_details")
        .eq("studio_id", userData.user.id)
        .maybeSingle();
      setStudioName(profileData?.studio_name ?? null);
      setContractDetails(mergeDetails(profileData?.contract_details));
      if (profileData?.default_deposit_percent != null) setDefaultDepositPercent(Number(profileData.default_deposit_percent));
      const { data: catalogData } = await supabase
        .from("service_catalog")
        .select("*")
        .eq("studio_id", userData.user.id)
        .order("order_index");
      setCatalog((catalogData as ServiceCatalogItem[]) ?? []);
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  // Populate the quick-fill panel once the client/booking records come in,
  // so stylists see (and can correct) the real current values, not blanks.
  useEffect(() => {
    if (client) {
      setBrideNameInput(client.bride_name ?? "");
      setWeddingDateInput(client.wedding_date ?? "");
      setVenueInput(client.venue ?? "");
    }
    if (booking) {
      setItems(booking.invoice_line_items ?? []);
      setContractTotalInput(booking.contract_total != null ? String(booking.contract_total) : "");
      setDepositInput(booking.deposit_amount != null ? String(booking.deposit_amount) : "");
    }
  }, [client, booking]);

  // Quote starts pre-filled from what she picked on the inquiry form, using
  // the stylist's own service list and prices. Everything stays editable.
  const prefillTried = useRef(false);
  const [prefilled, setPrefilled] = useState(false);
  useEffect(() => {
    if (loading || !booking || prefillTried.current) return;
    prefillTried.current = true;
    if ((booking.invoice_line_items ?? []).length > 0) return;
    if (!hasInquiryServices(booking.inquiry_details)) return;
    setItems(buildItemsFromInquiry(booking.inquiry_details!, catalog));
    setPrefilled(true);
  }, [loading, booking, catalog]);

  async function markSent() {
    if (!booking) return;
    await supabase.from("bookings").update({ contract_sent: true }).eq("id", booking.id);
    setBooking({ ...booking, contract_sent: true });
  }

  async function markSigned() {
    if (!booking) return;
    const signed_at = new Date().toISOString();
    await supabase.from("bookings").update({ contract_signed: true, contract_signed_at: signed_at }).eq("id", booking.id);
    setBooking({ ...booking, contract_signed: true, contract_signed_at: signed_at });
  }

  async function loadQuote() {
    const { data } = await supabase
      .from("quotes")
      .select("id, token, status, sent_to, sent_at, responded_at, signed_name, decline_reason")
      .eq("booking_id", bookingId)
      .order("sent_at", { ascending: false })
      .limit(1)
      .maybeSingle();
    setQuote((data as SentQuote | null) ?? null);
  }

  useEffect(() => {
    loadQuote();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [bookingId]);

  useEffect(() => {
    if (client?.email && !quoteEmail) setQuoteEmail(client.email);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [client]);

  async function sendQuote(sections: ContractSection[], context: Record<string, string>, balanceDue: number) {
    if (!booking || !client) return;
    const to = quoteEmail.trim();
    if (!to) {
      setQuoteMsg({ kind: "error", text: "Add the bride's email first." });
      return;
    }
    if (sections.length === 0) {
      setQuoteMsg({ kind: "error", text: "Set up your contract template first." });
      return;
    }
    if (!contractDetails.signature_name.trim() || !contractDetails.signature_authorized) {
      setQuoteMsg({
        kind: "error",
        text: "Add your signature in Settings > Contract first. It gets added to every contract before it goes to the bride.",
      });
      return;
    }
    setSendingQuote(true);
    setQuoteMsg(null);

    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) {
      setSendingQuote(false);
      setQuoteMsg({ kind: "error", text: "Please sign in again." });
      return;
    }

    // A new quote replaces any earlier one that's still waiting for an answer.
    await supabase.from("quotes").update({ status: "withdrawn" }).eq("booking_id", booking.id).eq("status", "sent");

    const snapshot = {
      studio_name: studioName || "Your Studio",
      bride_name: client.bride_name,
      bride_email: client.email ?? null,
      wedding_date: client.wedding_date ?? null,
      venue: client.venue ?? null,
      total: Number(booking.contract_total),
      deposit: Number(booking.deposit_amount),
      balance: balanceDue,
      items: (booking.invoice_line_items ?? []).map((i) => ({
        description: i.description,
        qty: Number(i.qty),
        rate: Number(i.rate),
      })),
      sections: sections.map((s) => ({ heading: s.heading, body: applyTemplateWithMarkers(s.body, context) })),
      stylist_signature: { name: contractDetails.signature_name.trim(), signed_at: new Date().toISOString() },
    };

    const { data: inserted, error: insertError } = await supabase
      .from("quotes")
      .insert({
        studio_id: uid,
        booking_id: booking.id,
        snapshot,
        message: quoteNote.trim() || null,
        sent_to: to,
      })
      .select("token")
      .single();

    if (insertError || !inserted) {
      setSendingQuote(false);
      setQuoteMsg({ kind: "error", text: "Couldn't create the quote. Make sure the quotes SQL has been run." });
      return;
    }

    const link = `${window.location.origin}/quote/${inserted.token}`;
    const studio = studioName || "your stylist";
    // A different subject and stamp keep Gmail from collapsing a re-sent quote into the old thread as "..." (hidden duplicate text).
    const isRevised = !!quote;
    const stamp = new Date().toLocaleDateString("en-US", { month: "short", day: "numeric" });
    const body =
      `Hi ${client.bride_name || "there"},\n\n` +
      `${quoteNote.trim() ? quoteNote.trim() + "\n\n" : ""}` +
      `Here is your quote and contract from ${studio}. Read everything, then accept and sign or decline:\n\n` +
      `Accept: ${link}?action=accept\n` +
      `Decline: ${link}?action=decline\n\n` +
      `Just reply to this email if you have any questions.\n\n${studio}`;

    const money = (n: number) => `$${Number(n).toFixed(2)}`;
    const quoteItems = (booking.invoice_line_items ?? []).map((i) => ({
      description: i.description,
      qty: Number(i.qty),
      rate: Number(i.rate),
    }));
    const prepared = [
      client.wedding_date ? format(parseISO(client.wedding_date), "MMMM d, yyyy") : null,
      client.venue || null,
    ]
      .filter(Boolean)
      .join("  ·  ");
    const html = brandedEmail({
      studioName: studioName || "Your Stylist",
      heading: isRevised ? "Your Updated Quote" : "Your Quote & Agreement",
      bodyHtml:
        (prepared
          ? `<p style="font-family:Georgia,'Times New Roman',serif;font-size:11px;letter-spacing:3px;text-transform:uppercase;color:#8a817a;text-align:center;margin:0 0 26px">Prepared for ${esc(client.bride_name || "you")}<br><span style="letter-spacing:1px;text-transform:none;font-style:italic;font-size:13px">${esc(prepared)}</span></p>`
          : "") +
        emailParagraph(`Dear ${client.bride_name || "there"},`) +
        (quoteNote.trim() ? emailParagraph(quoteNote.trim()) : "") +
        emailParagraph(
          `Thank you for considering ${studio} for your wedding. Below is your personalized quote. Your full service agreement is waiting for you online, where you can review every detail and accept or decline at your convenience.`
        ) +
        emailSectionTitle("Your investment") +
        (quoteItems.length > 0
          ? emailRows(
              quoteItems.map((i) => ({
                label: i.description,
                sub: i.qty !== 1 ? `${i.qty} x ${money(i.rate)}` : undefined,
                value: money(i.qty * i.rate),
              }))
            ) + `<div style="height:12px"></div>`
          : "") +
        emailRows([
          { label: "Total", value: money(Number(booking.contract_total)), strong: true },
          { label: "Deposit to reserve your date", value: money(Number(booking.deposit_amount)) },
          { label: "Remaining balance", value: money(balanceDue) },
        ]) +
        `<table role="presentation" cellpadding="0" cellspacing="0" style="margin:32px auto 6px"><tr>
<td align="center" style="background:#4D0E12"><a href="${link}?action=accept" style="display:inline-block;padding:15px 34px;color:#F8F9FA;font-family:Georgia,'Times New Roman',serif;font-size:12px;letter-spacing:3px;text-transform:uppercase;text-decoration:none">Review &amp; Accept</a></td>
<td width="12"></td>
<td align="center" style="border:1px solid #4D0E12"><a href="${link}?action=decline" style="display:inline-block;padding:14px 30px;color:#4D0E12;font-family:Georgia,'Times New Roman',serif;font-size:12px;letter-spacing:3px;text-transform:uppercase;text-decoration:none">Decline</a></td>
</tr></table>` +
        `<p style="font-family:Georgia,'Times New Roman',serif;font-size:13px;font-style:italic;color:#8a817a;text-align:center;margin:14px 0 26px">You will review the full agreement before anything is final.</p>` +
        emailParagraph(`If you have any questions, simply reply to this email. I would love to hear from you.`) +
        emailParagraph(`Warmly,\n${studio}`),
    });

    const { data: sessionData } = await supabase.auth.getSession();
    const res = await fetch("/api/send-email", {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${sessionData.session?.access_token ?? ""}` },
      body: JSON.stringify({
        to,
        subject: isRevised ? `Your updated quote and contract from ${studio} (${stamp})` : `Your quote and contract from ${studio}`,
        body,
        html,
        replyTo: userData.user?.email ?? null,
        fromName: studioName,
        bookingId: booking.id,
        templateName: "Quote + contract",
      }),
    });

    await supabase.from("bookings").update({ contract_sent: true }).eq("id", booking.id);
    setBooking({ ...booking, contract_sent: true });
    setSendingQuote(false);
    await loadQuote();

    if (res.ok) {
      setQuoteMsg({ kind: "ok", text: `Sent to ${to}. You'll get an email when she answers.` });
    } else {
      try {
        await navigator.clipboard.writeText(link);
      } catch {
        /* ignore */
      }
      setQuoteMsg({
        kind: "error",
        text: "The email couldn't be sent (email sending may not be set up yet), but the link was copied. Paste it in a text or email to her.",
      });
    }
  }

  async function copyQuoteLink() {
    if (!quote) return;
    await navigator.clipboard.writeText(`${window.location.origin}/quote/${quote.token}`);
    setQuoteMsg({ kind: "ok", text: "Link copied." });
  }

  function updateItem(id: string, patch: Partial<InvoiceLineItem>) {
    setItems((list) => list.map((i) => (i.id === id ? { ...i, ...patch } : i)));
  }

  // Saves the services onto the booking, the same place the invoice reads them
  // from, so the quote, contract, and invoice always show the same prices.
  async function saveServices() {
    if (!booking) return;
    setSavingItems(true);
    const subtotal = lineItemsSubtotal(items);
    const settings = booking.invoice_settings;
    const percentDeposit = (settings?.deposit_type ?? "percent") === "percent";
    const pct = Number(settings?.deposit_percent ?? defaultDepositPercent);
    const deposit = percentDeposit ? round2((subtotal * pct) / 100) : Number(booking.deposit_amount);
    const { error } = await supabase
      .from("bookings")
      .update({ invoice_line_items: items, contract_total: subtotal, deposit_amount: deposit })
      .eq("id", booking.id);
    setSavingItems(false);
    if (!error) {
      setBooking({ ...booking, invoice_line_items: items, contract_total: subtotal, deposit_amount: deposit });
      setItemsSaved(true);
      setTimeout(() => setItemsSaved(false), 2500);
    }
  }

  async function saveContractDetails() {
    if (!client || !booking) return;
    setSavingDetails(true);
    setDetailsSaved(false);

    const clientUpdates = {
      bride_name: brideNameInput.trim(),
      wedding_date: weddingDateInput || null,
      venue: venueInput.trim() || null,
    };
    const bookingUpdates = {
      contract_total: contractTotalInput ? Number(contractTotalInput) : 0,
      deposit_amount: depositInput ? Number(depositInput) : 0,
    };

    await supabase.from("clients").update(clientUpdates).eq("id", client.id);
    await supabase.from("bookings").update(bookingUpdates).eq("id", booking.id);

    setClient({ ...client, ...clientUpdates });
    setBooking({ ...booking, ...bookingUpdates });
    setSavingDetails(false);
    setDetailsSaved(true);
    setTimeout(() => setDetailsSaved(false), 2500);
  }

  if (loading || !booking) return <p className="text-charcoal/60">Loading...</p>;

  const totalPaid = payments.reduce((sum, p) => sum + Number(p.amount), 0);
  const balanceDue = Number(booking.contract_total) - totalPaid;
  const context = buildMergeContext(client, booking, balanceDue, studioName);

  const templateSections = (template?.sections as ContractSection[]) ?? [];
  const legacyClauses = (template?.custom_clauses as ContractClause[]) ?? [];
  const sections: ContractSection[] =
    templateSections.length > 0
      ? templateSections
      : template?.body
      ? [...parseLegacyBody(template.body), ...legacyClauses.map((c) => ({ id: c.id, heading: c.heading, body: c.body }))]
      : [];

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2 print:hidden">
        <div>
          <h1 className="font-script text-4xl leading-tight mb-1">Contract</h1>
          <p className="text-charcoal/60">
            {client?.bride_name ?? "Client"} ·{" "}
            <Link href={`/bookings/${bookingId}`} className="text-gold hover:underline">
              Back to booking
            </Link>{" "}
            ·{" "}
            <Link href="/contracts" className="text-gold hover:underline">
              Edit template
            </Link>
          </p>
        </div>
        <div className="flex gap-2 text-sm">
          <button onClick={markSent} disabled={booking.contract_sent} className="border border-charcoal/20 rounded-md px-3 py-2 disabled:opacity-50">
            {booking.contract_sent ? "Marked sent" : "Mark sent"}
          </button>
          <button onClick={markSigned} disabled={booking.contract_signed} className="border border-charcoal/20 rounded-md px-3 py-2 disabled:opacity-50">
            {booking.contract_signed ? "Marked signed" : "Mark signed"}
          </button>
          <button onClick={() => window.print()} className="bg-charcoal text-ivory rounded-md px-3 py-2 hover:bg-charcoal/90">
            Print / save PDF
          </button>
        </div>
      </div>

      <BookingTabs bookingId={bookingId} active="contract" />

      <section className="bg-white border border-charcoal/10 rounded-xl p-6 print:hidden">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-serif text-lg">Contract Details</h2>
          <span className="text-xs text-charcoal/50">
            Fills in the merge fields below — bride/venue/date also update the client profile, and
            the invoice total also updates this booking&apos;s invoice.
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          <label className="text-sm">
            <span className="block text-charcoal/60 mb-1">Bride&apos;s name</span>
            <input
              type="text"
              className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
              value={brideNameInput}
              onChange={(e) => setBrideNameInput(e.target.value)}
              placeholder="Bride's full name"
            />
          </label>
          <label className="text-sm">
            <span className="block text-charcoal/60 mb-1">Wedding date</span>
            <input
              type="date"
              className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
              value={weddingDateInput}
              onChange={(e) => setWeddingDateInput(e.target.value)}
            />
          </label>
          <label className="text-sm">
            <span className="block text-charcoal/60 mb-1">Wedding location</span>
            <input
              type="text"
              className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
              value={venueInput}
              onChange={(e) => setVenueInput(e.target.value)}
              placeholder="Venue name, city"
            />
          </label>
          <label className="text-sm">
            <span className="block text-charcoal/60 mb-1">Contract total ($)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
              value={contractTotalInput}
              onChange={(e) => setContractTotalInput(e.target.value)}
              placeholder="0.00"
            />
          </label>
          <label className="text-sm">
            <span className="block text-charcoal/60 mb-1">Deposit amount ($)</span>
            <input
              type="number"
              min="0"
              step="0.01"
              className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
              value={depositInput}
              onChange={(e) => setDepositInput(e.target.value)}
              placeholder="0.00"
            />
          </label>
        </div>
        <div className="flex items-center gap-3 mt-4">
          <button
            onClick={saveContractDetails}
            disabled={savingDetails}
            className="bg-charcoal text-ivory rounded-md px-4 py-2 text-sm disabled:opacity-50 hover:bg-charcoal/90"
          >
            {savingDetails ? "Saving..." : "Save details"}
          </button>
          {detailsSaved && <span className="text-sm text-gold">Saved — contract updated below.</span>}
        </div>
      </section>

      <section className="bg-white border border-charcoal/10 rounded-xl overflow-hidden print:hidden">
        <div className="bg-wine px-6 py-5 flex items-center justify-between flex-wrap gap-3">
          <div>
            <p className="text-[10px] uppercase tracking-[0.3em] text-gold">Send to {client?.bride_name?.split(" ")[0] || "the bride"}</p>
            <h2 className="font-serif text-xl text-[#F3E9DF] mt-1">Quote &amp; contract</h2>
          </div>
          {quote && (
            <span
              className={`text-[11px] uppercase tracking-[0.15em] px-3 py-1.5 border ${
                quote.status === "accepted"
                  ? "border-green-300/60 text-green-100"
                  : quote.status === "declined"
                  ? "border-red-300/60 text-red-100"
                  : "border-gold/60 text-gold"
              }`}
            >
              {quote.status === "sent"
                ? `Sent ${format(parseISO(quote.sent_at), "MMM d")} · waiting`
                : quote.status === "accepted"
                ? `Accepted${quote.signed_name ? ` by ${quote.signed_name}` : ""}`
                : quote.status === "declined"
                ? "Declined"
                : "Replaced"}
            </span>
          )}
        </div>

        <div className="p-6 space-y-7">
          {quote?.status === "declined" && (
            <div className="border border-red-200 bg-red-50/60 px-4 py-3 text-sm">
              <p className="text-red-800 font-medium">She declined this quote.</p>
              {quote.decline_reason && <p className="text-charcoal/80 mt-0.5">Why: {declineSummary(quote.decline_reason)}</p>}
              <p className="text-charcoal/60 mt-1">
                Change the services below, save, and send a revised quote. She won&apos;t need to fill out anything again.
              </p>
            </div>
          )}

          <div>
            <p className="text-[11px] uppercase tracking-[0.25em] text-wine mb-3">
              <span className="text-gold mr-2">1</span>Services in this quote
            </p>
            {prefilled && (
              <p className="text-xs text-charcoal bg-beige/30 border border-gold/30 px-3 py-2 mb-3">
                Filled in from what {client?.bride_name?.split(" ")[0] || "she"} picked on her inquiry. Check the services and
                prices, change anything, then click Save services.
              </p>
            )}
            <div className="border border-charcoal/15">
              <div className="hidden sm:grid grid-cols-[1fr_70px_100px_100px_28px] gap-3 bg-beige px-4 py-2.5 text-[9px] uppercase tracking-[0.25em] text-wine">
                <span>Service</span>
                <span>Qty</span>
                <span>Price</span>
                <span className="text-right">Amount</span>
                <span />
              </div>
              {items.length === 0 && (
                <p className="px-4 py-5 text-sm text-charcoal/60">
                  No services yet. Add what {client?.bride_name || "the bride"} is booking below.
                </p>
              )}
              {items.map((i) => (
                <div key={i.id} className="grid sm:grid-cols-[1fr_70px_100px_100px_28px] gap-3 items-center px-4 py-2.5 border-t border-charcoal/10">
                  <input
                    type="text"
                    value={i.description}
                    onChange={(e) => updateItem(i.id, { description: e.target.value })}
                    placeholder="Service"
                    className="w-full border border-transparent hover:border-charcoal/15 focus:border-charcoal/30 px-2 py-1.5 text-sm bg-transparent focus:outline-none"
                  />
                  <input
                    type="number"
                    min="1"
                    value={i.qty}
                    onChange={(e) => updateItem(i.id, { qty: Number(e.target.value) })}
                    aria-label="Quantity"
                    className="w-full border border-charcoal/15 px-2 py-1.5 text-sm focus:outline-none focus:border-charcoal/30"
                  />
                  <div className="flex items-center border border-charcoal/15 px-2 py-1.5 text-sm focus-within:border-charcoal/30">
                    <span className="text-charcoal/40 mr-1">$</span>
                    <input
                      type="number"
                      min="0"
                      step="0.01"
                      value={i.rate}
                      onChange={(e) => updateItem(i.id, { rate: Number(e.target.value) })}
                      aria-label="Price"
                      className="w-full bg-transparent focus:outline-none"
                    />
                  </div>
                  <span className="sm:text-right text-sm font-serif">${(Number(i.qty) * Number(i.rate)).toFixed(2)}</span>
                  <button
                    onClick={() => setItems((list) => list.filter((x) => x.id !== i.id))}
                    aria-label="Remove service"
                    className="text-charcoal/30 hover:text-red-600 text-lg leading-none"
                  >
                    ×
                  </button>
                </div>
              ))}
              <div className="border-t border-charcoal/15 bg-beige/40 px-4 py-3 flex flex-wrap justify-between gap-x-6 gap-y-1 text-sm">
                <span className="text-charcoal/60">
                  Same services and prices appear on the{" "}
                  <Link href={`/invoices/${bookingId}`} className="text-wine hover:underline">
                    invoice
                  </Link>
                </span>
                <span className="font-serif">
                  Total <b>${lineItemsSubtotal(items).toFixed(2)}</b>
                  <span className="text-charcoal/40 mx-2">·</span>Deposit ${Number(booking.deposit_amount).toFixed(2)}
                </span>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 mt-3 text-sm">
              {catalog.length > 0 && (
                <select
                  value=""
                  onChange={(e) => {
                    const svc = catalog.find((c) => c.id === e.target.value);
                    if (svc)
                      setItems((list) => [
                        ...list,
                        { id: crypto.randomUUID(), description: svc.name, qty: 1, rate: Number(svc.default_rate), catalog_id: svc.id },
                      ]);
                  }}
                  className="border border-charcoal/20 px-3 py-2 bg-white"
                >
                  <option value="">Add from your services…</option>
                  {catalog.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name} (${Number(c.default_rate).toFixed(0)})
                    </option>
                  ))}
                </select>
              )}
              <button
                onClick={() =>
                  setItems((list) => [...list, { id: crypto.randomUUID(), description: "", qty: 1, rate: 0, catalog_id: null }])
                }
                className="border border-charcoal/20 px-4 py-2 bg-white hover:bg-charcoal/5"
              >
                + Custom line
              </button>
              <button
                onClick={saveServices}
                disabled={savingItems}
                className="border border-wine text-wine px-4 py-2 text-xs uppercase tracking-[0.15em] disabled:opacity-50 hover:bg-wine hover:text-ivory"
              >
                {savingItems ? "Saving..." : "Save services"}
              </button>
              {itemsSaved && <span className="text-gold">Saved</span>}
            </div>
            {JSON.stringify(items) !== JSON.stringify(booking.invoice_line_items ?? []) && (
              <p className="text-sm text-amber-700 mt-3">You have unsaved changes to the services. Click Save services, then send.</p>
            )}
          </div>

          <div>
            <p className="text-[11px] uppercase tracking-[0.25em] text-wine mb-3">
              <span className="text-gold mr-2">2</span>Where to send it
            </p>
            <div className="grid sm:grid-cols-2 gap-4">
              <label className="text-sm">
                <span className="block text-charcoal/60 mb-1">Bride&apos;s email</span>
                <input
                  type="email"
                  value={quoteEmail}
                  onChange={(e) => setQuoteEmail(e.target.value)}
                  placeholder="bride@email.com"
                  className="w-full border border-charcoal/20 px-3 py-2.5 focus:outline-none focus:border-charcoal/40"
                />
              </label>
              <label className="text-sm">
                <span className="block text-charcoal/60 mb-1">Personal note (optional)</span>
                <input
                  type="text"
                  value={quoteNote}
                  onChange={(e) => setQuoteNote(e.target.value)}
                  placeholder="So excited to be part of your day!"
                  className="w-full border border-charcoal/20 px-3 py-2.5 focus:outline-none focus:border-charcoal/40"
                />
              </label>
            </div>
          </div>

          <div className="border-t border-charcoal/10 pt-5">
            <p className="text-sm text-charcoal/60 mb-4">
              {client?.bride_name?.split(" ")[0] || "She"} gets a private link to read the quote and contract, then accept &amp;
              sign or decline. Your signature is added automatically. You get a notification either way.
            </p>
            <div className="flex items-center flex-wrap gap-3">
              <button
                onClick={() => sendQuote(sections, context, balanceDue)}
                disabled={sendingQuote || JSON.stringify(items) !== JSON.stringify(booking.invoice_line_items ?? [])}
                title={
                  JSON.stringify(items) !== JSON.stringify(booking.invoice_line_items ?? [])
                    ? "Save your services first"
                    : undefined
                }
                className="bg-wine text-ivory px-7 py-3 text-xs uppercase tracking-[0.2em] disabled:opacity-50 hover:bg-wine/90"
              >
                {sendingQuote
                  ? "Sending..."
                  : quote?.status === "sent"
                  ? "Send a new quote"
                  : quote?.status === "declined"
                  ? "Send a revised quote"
                  : "Send quote & contract"}
              </button>
              {quote && quote.status !== "withdrawn" && (
                <button onClick={copyQuoteLink} className="border border-charcoal/25 px-6 py-3 text-xs uppercase tracking-[0.2em] hover:bg-charcoal/5">
                  Copy bride&apos;s link
                </button>
              )}
              {quoteMsg && (
                <span className={`text-sm ${quoteMsg.kind === "ok" ? "text-green-700" : "text-red-700"}`}>{quoteMsg.text}</span>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white border border-charcoal/10 rounded-xl p-8 md:p-12">
        <ContractLetterhead
          studioName={studioName || "Your Studio"}
          brideName={client?.bride_name}
          weddingDate={client?.wedding_date ? format(parseISO(client.wedding_date), "MMMM d, yyyy") : undefined}
          venue={client?.venue || undefined}
        />

        {sections.length === 0 ? (
          <p className="text-charcoal/60 text-sm">No contract template set up yet.</p>
        ) : (
          sections.map((section, i) => (
            <div key={section.id}>
              <ContractSectionHeading numeral={toRoman(i + 1)} title={section.heading} />
              <ContractDocument text={applyTemplateWithMarkers(section.body, context)} />
            </div>
          ))
        )}

        <ContractSignatureBlock studioName={studioName || "Your Studio"} brideName={client?.bride_name} stylistSignature={contractDetails.signature_name} />
        <ContractFooter />
      </section>
    </div>
  );
}

export default function ContractPage() {
  return (
    <AuthGuard>
      <ContractContent />
    </AuthGuard>
  );
}
