"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/components/Logo";
import ContractDocument, { ContractSectionHeading } from "@/components/ContractDocument";
import { toRoman } from "@/lib/contractSections";
import { DECLINE_REASONS, DeclineCode, encodeDecline } from "@/lib/declineReasons";

export interface QuoteSnapshot {
  studio_name: string;
  bride_name: string;
  bride_email?: string | null;
  wedding_date: string | null;
  venue: string | null;
  total: number;
  deposit: number;
  balance: number;
  items?: { description: string; qty: number; rate: number }[];
  sections: { heading: string; body: string }[];
  stylist_signature?: { name: string; signed_at: string } | null;
}

interface QuoteData {
  status: "sent" | "accepted" | "declined" | "withdrawn";
  snapshot: QuoteSnapshot;
  message: string | null;
  sent_at: string;
  responded_at: string | null;
  signed_name: string | null;
}

const money = (n: number) => `$${Number(n).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export default function QuotePage() {
  const { token } = useParams<{ token: string }>();
  const [quote, setQuote] = useState<QuoteData | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing">("loading");
  const [name, setName] = useState("");
  const [agree, setAgree] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [reasonCode, setReasonCode] = useState<DeclineCode | "">("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    (async () => {
      const { data } = await supabase.rpc("get_quote", { p_token: token });
      if (!data) {
        setState("missing");
        return;
      }
      setQuote(data as QuoteData);
      setState("ready");

      // Arrived from the Accept / Decline button in the email: jump to her answer.
      const action = new URLSearchParams(window.location.search).get("action");
      if (action === "decline") setDeclining(true);
      if (action === "accept" || action === "decline") {
        setTimeout(() => document.getElementById("answer")?.scrollIntoView({ behavior: "smooth", block: "center" }), 300);
      }
    })();
  }, [token]);

  async function respond(action: "accept" | "decline") {
    setBusy(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc("respond_quote", {
      p_token: token,
      p_action: action,
      p_name: name,
      p_reason: action === "decline" ? encodeDecline(reasonCode, reason) : reason,
    });
    setBusy(false);
    const res = data as { ok: boolean; error?: string; status?: "accepted" | "declined" } | null;
    if (rpcError || !res?.ok) {
      setError(res?.error ?? "Something went wrong. Please try again.");
      return;
    }
    // Tell the stylist (fire and forget).
    fetch("/api/quote/notify", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token }),
    }).catch(() => {});
    setQuote((q) =>
      q
        ? {
            ...q,
            status: res.status ?? q.status,
            signed_name: action === "accept" ? name.trim() : q.signed_name,
            responded_at: new Date().toISOString(),
          }
        : q
    );
  }

  if (state === "loading") {
    return <main className="min-h-screen bg-ivory flex items-center justify-center text-charcoal/60">Loading...</main>;
  }
  if (state === "missing" || !quote) {
    return (
      <main className="min-h-screen bg-ivory flex items-center justify-center px-6 text-center">
        <div>
          <Logo />
          <p className="mt-6 text-charcoal/70">This quote link isn&apos;t valid. Please contact your stylist for a new one.</p>
        </div>
      </main>
    );
  }

  const s = quote.snapshot;
  const answered = quote.status === "accepted" || quote.status === "declined";
  const dateText = s.wedding_date ? format(parseISO(s.wedding_date), "MMMM d, yyyy") : null;

  return (
    <main className="min-h-screen bg-beige/40 text-charcoal sm:py-8">
      <div className="max-w-3xl mx-auto bg-white shadow-[0_2px_24px_rgba(0,0,0,0.12)]">
        <div className="bg-wine text-center px-6 pt-12 pb-24">
          <p className="font-script text-5xl md:text-6xl leading-none text-[#F3E9DF]">{s.studio_name}</p>
          <p className="text-[10px] uppercase tracking-[0.35em] text-gold mt-4">Bridal Hair &amp; Makeup</p>
          <p className="inline-block mt-7 border border-gold text-gold px-6 py-2 text-[11px] uppercase tracking-[0.3em]">
            Quote &amp; Service Agreement
          </p>
        </div>
      <div className="px-5 md:px-14 pb-12 space-y-8">
        {quote.status === "accepted" && (
          <div className="bg-white border border-charcoal/10 rounded-xl p-6 text-center">
            <p className="font-serif text-xl mb-1">Thank you, you&apos;re booked.</p>
            <p className="text-sm text-charcoal/70">
              You accepted and signed{quote.signed_name ? ` as ${quote.signed_name}` : ""}. {s.studio_name} has been
              notified and will be in touch with next steps.
            </p>
          </div>
        )}
        {quote.status === "declined" && (
          <div className="bg-white border border-charcoal/10 rounded-xl p-6 text-center">
            <p className="font-serif text-xl mb-1">Thanks for letting us know.</p>
            <p className="text-sm text-charcoal/70">
              You declined this quote and {s.studio_name} has been notified. If you change your mind, just reach out.
            </p>
          </div>
        )}
        {quote.status === "withdrawn" && (
          <div className="bg-white border border-charcoal/10 rounded-xl p-6 text-center text-sm text-charcoal/70">
            This quote was replaced or withdrawn. Please check your email for the latest one.
          </div>
        )}

        <article>
          <div className="grid grid-cols-2 gap-3 md:gap-4 -mt-16 mb-10 relative">
            {[
              ["Client", s.bride_name],
              ["Wedding date", dateText ?? "To be confirmed"],
              ["Venue", s.venue || "To be confirmed"],
              ["Hair & makeup artist", s.studio_name],
            ].map(([label, value]) => (
              <div key={label} className="bg-white border border-charcoal/10 border-t-2 border-t-gold px-4 py-4 shadow-[0_4px_14px_rgba(0,0,0,0.08)]">
                <p className="text-[9px] uppercase tracking-[0.25em] text-gold mb-1.5">{label}</p>
                <p className="font-serif text-[15px] leading-snug">{value}</p>
              </div>
            ))}
          </div>

          <h2 className="text-center text-[13px] uppercase tracking-[0.3em] text-wine mb-5">
            <span className="text-gold text-[8px] mx-3 align-middle">&#9670;</span>Your Investment<span className="text-gold text-[8px] mx-3 align-middle">&#9670;</span>
          </h2>
          {s.items && s.items.length > 0 && (
            <table className="w-full font-serif text-[15px] mb-4">
              <thead>
                <tr className="text-[9px] uppercase tracking-[0.3em] text-wine text-left bg-beige">
                  <th className="font-normal py-3 px-3">Description</th>
                  <th className="font-normal py-3 px-3 text-center w-16">Qty</th>
                  <th className="font-normal py-3 px-3 text-right w-28">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-charcoal/10">
                {s.items.map((it, i) => (
                  <tr key={i}>
                    <td className="py-3 px-3">{it.description}</td>
                    <td className="py-3 px-3 text-center text-charcoal/60">{it.qty}</td>
                    <td className="py-3 px-3 text-right">{money(it.qty * it.rate)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <div className="ml-auto max-w-xs font-serif text-[15px] bg-beige px-5 py-4 space-y-1.5">
            <div className="flex justify-between text-wine text-lg border-b border-wine/40 pb-2 mb-1">
              <span>Total</span>
              <span>{money(s.total)}</span>
            </div>
            <div className="flex justify-between text-charcoal/80">
              <span>Deposit to reserve date</span>
              <span>{money(s.deposit)}</span>
            </div>
            <div className="flex justify-between text-charcoal/80">
              <span>Remaining balance</span>
              <span>{money(s.balance)}</span>
            </div>
          </div>
          {quote.message && (
            <p className="mt-6 font-serif italic text-[15px] leading-7 text-charcoal/80 whitespace-pre-line border-t border-charcoal/10 pt-5">
              {quote.message}
            </p>
          )}

          <div className="mt-12 space-y-1">
            <p className="text-center text-[13px] uppercase tracking-[0.3em] text-wine mb-6"><span className="text-gold text-[8px] mx-3 align-middle">&#9670;</span>Terms &amp; Conditions<span className="text-gold text-[8px] mx-3 align-middle">&#9670;</span></p>
            {s.sections.map((section, i) => (
              <div key={i}>
                <ContractSectionHeading numeral={toRoman(i + 1)} title={section.heading} />
                <ContractDocument text={section.body} />
              </div>
            ))}
          </div>
        </article>

        <section className="grid sm:grid-cols-2 gap-x-10 gap-y-6">
          <div>
            <div className="border-b border-charcoal/40 h-14 flex items-end">
              {s.stylist_signature?.name && (
                <span className="font-script text-4xl leading-none pb-1">{s.stylist_signature.name}</span>
              )}
            </div>
            <p className="text-[9px] uppercase tracking-[0.25em] text-charcoal/50 mt-1.5">
              Signed for {s.studio_name}
              {s.stylist_signature?.signed_at ? ` · ${format(parseISO(s.stylist_signature.signed_at), "MMMM d, yyyy")}` : ""}
            </p>
          </div>
          <div>
            <div className="border-b border-charcoal/40 h-14 flex items-end">
              {quote.status === "accepted" && quote.signed_name && (
                <span className="font-script text-4xl leading-none pb-1">{quote.signed_name}</span>
              )}
            </div>
            <p className="text-[9px] uppercase tracking-[0.25em] text-charcoal/50 mt-1.5">
              Client{quote.status === "accepted" && quote.responded_at ? ` · ${format(parseISO(quote.responded_at), "MMMM d, yyyy")}` : ""}
            </p>
          </div>
        </section>

        {quote.status === "sent" && (
          <section id="answer" className="border-t-2 border-wine pt-8 space-y-5">
            <h2 className="text-center text-[13px] uppercase tracking-[0.3em] text-wine">Acceptance &amp; Signature</h2>

            {!declining ? (
              <>
                <label className="block text-sm">
                  <span className="block text-charcoal/60 mb-1">Type your full name to sign</span>
                  <input
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Full name"
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/40"
                  />
                </label>
                <label className="flex gap-2 text-sm text-charcoal/80">
                  <input type="checkbox" checked={agree} onChange={(e) => setAgree(e.target.checked)} className="mt-1" />
                  <span>I have read and agree to the quote and contract above, and my typed name is my signature.</span>
                </label>
                {error && <p className="text-sm text-red-700">{error}</p>}
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => respond("accept")}
                    disabled={busy || !agree || !name.trim()}
                    className="bg-wine text-ivory px-7 py-3 text-xs uppercase tracking-[0.2em] disabled:opacity-40 hover:bg-wine/90"
                  >
                    {busy ? "Sending..." : "Accept & sign"}
                  </button>
                  <button
                    onClick={() => {
                      setDeclining(true);
                      setError(null);
                    }}
                    disabled={busy}
                    className="border border-charcoal/30 rounded-md px-5 py-2.5 text-sm hover:bg-charcoal/5"
                  >
                    Decline
                  </button>
                </div>
              </>
            ) : (
              <>
                <div className="text-sm">
                  <span className="block text-charcoal/60 mb-2">What best describes your decision?</span>
                  <div className="flex flex-wrap gap-2">
                    {DECLINE_REASONS.map((r) => (
                      <button
                        key={r.code}
                        type="button"
                        onClick={() => setReasonCode(r.code)}
                        className={`rounded-full border px-4 py-2 text-sm transition-colors ${
                          reasonCode === r.code
                            ? "bg-charcoal text-ivory border-charcoal"
                            : "border-charcoal/25 hover:bg-charcoal/5"
                        }`}
                      >
                        {r.label}
                      </button>
                    ))}
                  </div>
                </div>
                <label className="block text-sm">
                  <span className="block text-charcoal/60 mb-1">Anything you&apos;d like to share? (optional)</span>
                  <textarea
                    rows={3}
                    maxLength={1000}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="For example: we went with another artist, or the date changed."
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/40"
                  />
                </label>
                {error && <p className="text-sm text-red-700">{error}</p>}
                <div className="flex flex-wrap gap-3">
                  <button
                    onClick={() => respond("decline")}
                    disabled={busy || !reasonCode}
                    className="bg-wine text-ivory px-7 py-3 text-xs uppercase tracking-[0.2em] disabled:opacity-40 hover:bg-wine/90"
                  >
                    {busy ? "Sending..." : "Confirm decline"}
                  </button>
                  <button
                    onClick={() => setDeclining(false)}
                    disabled={busy}
                    className="border border-charcoal/30 rounded-md px-5 py-2.5 text-sm hover:bg-charcoal/5"
                  >
                    Go back
                  </button>
                </div>
              </>
            )}
          </section>
        )}

        {answered && quote.responded_at && (
          <p className="text-center text-xs text-charcoal/50">
            Answered {format(parseISO(quote.responded_at), "MMMM d, yyyy 'at' h:mm a")}
          </p>
        )}
        <p className="text-center text-xs text-charcoal/40">Sent with Vayled</p>
      </div>
      <div className="bg-beige text-center py-5 font-serif italic text-wine">With gratitude, {s.studio_name}</div>
      </div>
    </main>
  );
}
