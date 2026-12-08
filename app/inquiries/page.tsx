"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import { supabase } from "@/lib/supabaseClient";
import { Booking, Client } from "@/lib/types";
import { summarizeInquiry } from "@/lib/inquiryPrefill";
import { declineSummary, parseDecline } from "@/lib/declineReasons";
import { INQUIRY_DECLINE_REASONS } from "@/lib/inquiryDecline";
import { useRouter } from "next/navigation";
import { differenceInCalendarDays, formatDistanceToNowStrict, parseISO } from "date-fns";

type BookingWithClient = Booking & { clients: Client | null };
type QuoteInfo = {
  booking_id: string;
  status: "sent" | "accepted" | "declined" | "withdrawn";
  sent_at: string;
  responded_at: string | null;
  decline_reason: string | null;
  signed_name: string | null;
};

function InquiriesContent() {
  const [inquiries, setInquiries] = useState<BookingWithClient[]>([]);
  const [loading, setLoading] = useState(true);
  const [quotes, setQuotes] = useState<Record<string, QuoteInfo>>({});
  const router = useRouter();
  const [declining, setDeclining] = useState<BookingWithClient | null>(null);
  const [declineBusy, setDeclineBusy] = useState(false);

  async function load() {
    const { data } = await supabase.from("bookings").select("*, clients(*)").eq("status", "inquiry");
    const sorted = ((data as any) ?? []).sort((a: any, b: any) => {
      const dateA = a.clients?.wedding_date;
      const dateB = b.clients?.wedding_date;
      if (!dateA && !dateB) return 0;
      if (!dateA) return 1;
      if (!dateB) return -1;
      return dateA < dateB ? -1 : dateA > dateB ? 1 : 0;
    });
    setInquiries(sorted);
    // Latest quote sent for each inquiry (so a decline or acceptance shows up here).
    const { data: qData } = await supabase
      .from("quotes")
      .select("booking_id, status, sent_at, responded_at, decline_reason, signed_name")
      .neq("status", "withdrawn")
      .order("sent_at", { ascending: true });
    const latest: Record<string, QuoteInfo> = {};
    for (const q of (qData as QuoteInfo[]) ?? []) latest[q.booking_id] = q;
    setQuotes(latest);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function convertToProject(bookingId: string) {
    setInquiries(inquiries.filter((b) => b.id !== bookingId));
    const { error } = await supabase.from("bookings").update({ status: "booked" }).eq("id", bookingId);
    if (error) load();
  }

  // Declined and no longer wanted: moves out of Inquiries into Projects > Cancelled.
  async function closeInquiry(b: BookingWithClient) {
    if (!window.confirm(`Close ${b.clients?.bride_name ?? "this inquiry"}? It moves to Cancelled under Projects.`)) return;
    setInquiries((list) => list.filter((x) => x.id !== b.id));
    const { error } = await supabase.from("bookings").update({ status: "cancelled" }).eq("id", b.id);
    if (error) load();
  }

  // Stylist turns the inquiry down: it moves to Projects > Cancelled, with her reason saved.
  async function declineInquiry(b: BookingWithClient, code: (typeof INQUIRY_DECLINE_REASONS)[number], sendEmail: boolean) {
    setDeclineBusy(true);
    const details = { ...((b.inquiry_details as Record<string, unknown>) ?? {}), declined_by_stylist: { reason: code.code, label: code.label, at: new Date().toISOString() } };
    const { error } = await supabase.from("bookings").update({ status: "cancelled", inquiry_details: details }).eq("id", b.id);
    setDeclineBusy(false);
    if (error) {
      window.alert("Couldn't decline this inquiry. Please try again.");
      return;
    }
    setInquiries((list) => list.filter((x) => x.id !== b.id));
    setDeclining(null);
    if (sendEmail) router.push(`/emails?booking=${b.id}&template=${encodeURIComponent(code.template)}`);
  }

  return (
    <div>
      {declining && (
        <div className="fixed inset-0 z-50 bg-charcoal/50 flex items-center justify-center px-4" onClick={() => setDeclining(null)}>
          <div className="bg-white w-full max-w-md p-6 shadow-xl" onClick={(e) => e.stopPropagation()}>
            <p className="text-[10px] uppercase tracking-[0.3em] text-gold">Decline inquiry</p>
            <h2 className="font-serif text-xl mt-1 mb-1">{declining.clients?.bride_name ?? "This inquiry"}</h2>
            <p className="text-sm text-charcoal/60 mb-4">
              Pick the reason. We&apos;ll move her to Cancelled and open a kind, ready-to-edit email you can send.
            </p>
            <div className="space-y-2">
              {INQUIRY_DECLINE_REASONS.map((r) => (
                <button
                  key={r.code}
                  disabled={declineBusy}
                  onClick={() => declineInquiry(declining, r, true)}
                  className="w-full text-left border border-charcoal/20 px-4 py-3 text-sm hover:bg-wine hover:text-ivory hover:border-wine disabled:opacity-50"
                >
                  {r.label}
                </button>
              ))}
            </div>
            <div className="flex justify-between items-center mt-5 text-sm">
              <button onClick={() => setDeclining(null)} className="text-charcoal/60 hover:underline">
                Cancel
              </button>
              <button
                disabled={declineBusy}
                onClick={() => declineInquiry(declining, INQUIRY_DECLINE_REASONS[4], false)}
                className="text-charcoal/60 hover:underline disabled:opacity-50"
              >
                Decline without an email
              </button>
            </div>
          </div>
        </div>
      )}
      <div className="flex items-center justify-between flex-wrap gap-2 mb-1">
        <h1 className="font-script text-4xl leading-tight">Inquiries</h1>
        <Link href="/bookings" className="text-sm text-gold hover:underline">
          View projects →
        </Link>
      </div>
      <p className="text-sm text-charcoal/50 mb-6">
        New leads from your inquiry form, waiting to be followed up and booked.
      </p>

      {loading ? (
        <p className="text-charcoal/60">Loading...</p>
      ) : inquiries.length === 0 ? (
        <div className="bg-white border border-charcoal/10 rounded-xl p-8 text-center">
          <p className="font-serif text-lg mb-1">No inquiries right now</p>
          <p className="text-sm text-charcoal/60">
            New leads submitted through your inquiry form will show up here first, before you convert them to a
            project.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {inquiries.map((b) => {
            const weddingDate = b.clients?.wedding_date ? parseISO(b.clients.wedding_date) : null;
            const daysUntilWedding = weddingDate ? differenceInCalendarDays(weddingDate, new Date()) : null;
            const weddingUrgent = daysUntilWedding !== null && daysUntilWedding >= 0 && daysUntilWedding < 60;
            const weddingPast = daysUntilWedding !== null && daysUntilWedding < 0;

            const inquiredAgo = formatDistanceToNowStrict(new Date(b.created_at), { addSuffix: true });
            const daysSinceInquiry = differenceInCalendarDays(new Date(), new Date(b.created_at));
            const staleClass =
              daysSinceInquiry >= 7 ? "text-red-600" : daysSinceInquiry >= 3 ? "text-amber-600" : "text-charcoal/50";

            return (
              <div
                key={b.id}
                className="bg-white border border-charcoal/10 rounded-xl p-5 flex flex-col md:flex-row md:items-center gap-4 hover:border-charcoal/20 transition-colors"
              >
                <Link href={`/bookings/${b.id}`} className="flex-1 min-w-0 block">
                  <div className="flex items-baseline justify-between gap-3 flex-wrap">
                    <p className="font-serif text-lg">{b.clients?.bride_name ?? "Unknown client"}</p>
                    <span className={`text-xs shrink-0 ${staleClass}`}>
                      Inquired {inquiredAgo}
                      {daysSinceInquiry >= 7 ? " — follow up" : ""}
                    </span>
                  </div>
                  <p className="text-sm text-charcoal/60 mt-1">
                    {weddingDate ? (
                      <>
                        Wedding {b.clients?.wedding_date}
                        {weddingPast ? (
                          <span className="text-charcoal/40"> · date has passed</span>
                        ) : (
                          <span className={weddingUrgent ? "text-red-600" : "text-charcoal/50"}>
                            {" "}
                            · {daysUntilWedding} day{daysUntilWedding === 1 ? "" : "s"} away
                          </span>
                        )}
                      </>
                    ) : (
                      "No wedding date set"
                    )}
                  </p>
                  {quotes[b.id] && (
                    <p
                      className={`text-xs mt-1.5 inline-block rounded-full px-2.5 py-0.5 border ${
                        quotes[b.id].status === "declined"
                          ? "border-red-700/30 text-red-800 bg-red-50"
                          : quotes[b.id].status === "accepted"
                          ? "border-green-700/30 text-green-800 bg-green-50"
                          : "border-charcoal/20 text-charcoal/70"
                      }`}
                    >
                      {quotes[b.id].status === "declined"
                        ? "Quote declined"
                        : quotes[b.id].status === "accepted"
                        ? `Quote accepted${quotes[b.id].signed_name ? ` by ${quotes[b.id].signed_name}` : ""}`
                        : "Quote sent, waiting for her answer"}
                    </p>
                  )}
                  {quotes[b.id]?.status === "declined" && (
                    <p className="text-xs text-charcoal/70 mt-1.5">
                      {declineSummary(quotes[b.id].decline_reason) ? `Why: ${declineSummary(quotes[b.id].decline_reason)}` : "She didn't say why."}
                    </p>
                  )}
                  {summarizeInquiry(b.inquiry_details) && (
                    <p className="text-xs text-charcoal/70 mt-1.5">Wants: {summarizeInquiry(b.inquiry_details)}</p>
                  )}
                  {(b.clients?.venue || b.clients?.referral_source) && (
                    <p className="text-xs text-charcoal/50 mt-1.5 flex items-center gap-2 flex-wrap">
                      {b.clients?.venue && <span>{b.clients.venue}</span>}
                      {b.clients?.referral_source && (
                        <span className="bg-beige/50 text-charcoal/60 rounded px-2 py-0.5 uppercase tracking-wide text-[10px]">
                          {b.clients.referral_source}
                        </span>
                      )}
                    </p>
                  )}
                </Link>

                <div className="flex items-center gap-4 shrink-0 md:pl-2">
                  {b.clients?.email && (
                    <a href={`mailto:${b.clients.email}`} className="text-xs text-gold hover:underline whitespace-nowrap">
                      Email
                    </a>
                  )}
                  {b.clients?.phone && (
                    <a href={`tel:${b.clients.phone}`} className="text-xs text-gold hover:underline whitespace-nowrap">
                      Call
                    </a>
                  )}
                  <Link
                    href={`/contracts/${b.id}`}
                    className="border border-charcoal/20 rounded-md px-3 py-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-ivory"
                  >
                    {quotes[b.id]?.status === "declined"
                      ? "Send a new quote"
                      : quotes[b.id]
                      ? "View quote"
                      : "Send quote & contract"}
                  </Link>
                  {quotes[b.id]?.status === "declined" && (
                    <Link
                      href={`/emails?booking=${b.id}&template=${encodeURIComponent(parseDecline(quotes[b.id].decline_reason).template)}`}
                      className="border border-charcoal/20 rounded-md px-3 py-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-ivory"
                    >
                      Send follow-up
                    </Link>
                  )}
                  {quotes[b.id]?.status === "declined" && (
                    <button
                      onClick={() => closeInquiry(b)}
                      className="border border-red-200 text-red-700 rounded-md px-3 py-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-red-50"
                    >
                      Close inquiry
                    </button>
                  )}
                  {!quotes[b.id] && (
                    <button
                      onClick={() => setDeclining(b)}
                      className="border border-red-200 text-red-700 rounded-md px-3 py-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-red-50"
                    >
                      Decline
                    </button>
                  )}
                  <button
                    onClick={() => convertToProject(b.id)}
                    className="bg-charcoal text-ivory rounded-md px-3 py-1.5 text-xs whitespace-nowrap shrink-0 hover:bg-charcoal/90"
                  >
                    Convert to project
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function InquiriesPage() {
  return (
    <AuthGuard>
      <InquiriesContent />
    </AuthGuard>
  );
}
