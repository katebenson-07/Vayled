"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { format, parseISO } from "date-fns";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/components/Logo";
import ContractDocument, { ContractSectionHeading } from "@/components/ContractDocument";
import { toRoman } from "@/lib/contractSections";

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
      p_reason: reason,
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
    <main className="min-h-screen bg-ivory text-charcoal">
      <div className="max-w-3xl mx-auto px-5 py-10 space-y-8">
        <div className="text-center space-y-2">
          <p className="text-xs uppercase tracking-[0.25em] text-charcoal/60">{s.studio_name}</p>
          <h1 className="font-script text-4xl md:text-5xl">Your quote &amp; contract</h1>
          <p className="text-charcoal/60 text-sm">
            Prepared for {s.bride_name}
            {dateText ? ` · ${dateText}` : ""}
            {s.venue ? ` · ${s.venue}` : ""}
          </p>
        </div>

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

        <section className="bg-white border border-charcoal/10 rounded-xl p-6">
          <h2 className="font-serif text-lg mb-4">Your quote</h2>
          {s.items && s.items.length > 0 && (
            <div className="divide-y divide-charcoal/10 text-sm mb-4 pb-2 border-b border-charcoal/20">
              {s.items.map((it, i) => (
                <div key={i} className="flex justify-between py-2">
                  <span>
                    {it.description}
                    {it.qty !== 1 && <span className="text-charcoal/50"> × {it.qty}</span>}
                  </span>
                  <span>{money(it.qty * it.rate)}</span>
                </div>
              ))}
            </div>
          )}
          <div className="divide-y divide-charcoal/10 text-sm">
            <div className="flex justify-between py-2">
              <span>Total</span>
              <span className="font-medium">{money(s.total)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span>Deposit to reserve your date</span>
              <span className="font-medium">{money(s.deposit)}</span>
            </div>
            <div className="flex justify-between py-2">
              <span>Remaining balance</span>
              <span className="font-medium">{money(s.balance)}</span>
            </div>
          </div>
          {quote.message && (
            <p className="mt-5 text-sm text-charcoal/80 whitespace-pre-line border-t border-charcoal/10 pt-4">
              {quote.message}
            </p>
          )}
        </section>

        <section className="bg-white border border-charcoal/10 rounded-xl p-6 md:p-10">
          <h2 className="font-serif text-lg mb-5">Contract</h2>
          <div className="space-y-2">
            {s.sections.map((section, i) => (
              <div key={i}>
                <ContractSectionHeading numeral={toRoman(i + 1)} title={section.heading} />
                <ContractDocument text={section.body} />
              </div>
            ))}
          </div>
        </section>

        {quote.status === "sent" && (
          <section id="answer" className="bg-white border border-charcoal/10 rounded-xl p-6 space-y-5">
            <h2 className="font-serif text-lg">Your answer</h2>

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
                    className="bg-charcoal text-ivory rounded-md px-5 py-2.5 text-sm disabled:opacity-40 hover:bg-charcoal/90"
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
                    disabled={busy}
                    className="bg-charcoal text-ivory rounded-md px-5 py-2.5 text-sm disabled:opacity-40 hover:bg-charcoal/90"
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
    </main>
  );
}
