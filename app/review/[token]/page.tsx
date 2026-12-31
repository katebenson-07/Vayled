"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/components/Logo";

type Info = { studio_name: string; bride_name: string; status: string };

const inputCls =
  "w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30 text-sm";

export default function ReviewPage() {
  const { token } = useParams<{ token: string }>();
  const [info, setInfo] = useState<Info | null | undefined>(undefined);
  const [rating, setRating] = useState(0);
  const [hoverStar, setHoverStar] = useState(0);
  const [text, setText] = useState("");
  const [name, setName] = useState("");
  const [ok, setOk] = useState(true);
  const [company, setCompany] = useState(""); // honeypot
  const [loadedAt] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    supabase.rpc("get_review_request", { p_token: token }).then(({ data }) => {
      const i = (data as Info | null) ?? null;
      setInfo(i);
      if (i?.bride_name) {
        // Prefill "Sarah M." from "Sarah Miller".
        const parts = i.bride_name.trim().split(/\s+/);
        setName(parts.length > 1 ? `${parts[0]} ${parts[parts.length - 1][0]}.` : parts[0]);
      }
    });
  }, [token]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (company.trim() !== "" || Date.now() - loadedAt < 3000) {
      setDone(true);
      return;
    }
    if (!rating) return setError("Please choose a star rating.");
    if (!text.trim()) return setError("Please write a few words about your experience.");
    setSubmitting(true);
    const { data, error: err } = await supabase.rpc("submit_review", {
      p_token: token,
      p_rating: rating,
      p_text: text,
      p_name: name,
      p_ok: ok,
    });
    setSubmitting(false);
    const res = data as { ok?: boolean; error?: string } | null;
    if (err || !res?.ok) return setError(res?.error ?? "Something went wrong. Please try again.");
    setDone(true);
  }

  const shell = (children: React.ReactNode) => (
    <div className="min-h-screen bg-charcoal flex items-center justify-center p-6">
      <div className="w-full max-w-md">
        <div className="text-center mb-8">
          <Logo size="md" className="text-ivory justify-center mb-3" />
        </div>
        {children}
      </div>
    </div>
  );

  if (info === undefined) return <div className="min-h-screen bg-charcoal" />;
  if (info === null) {
    return shell(
      <p className="text-center text-beige/80">This review link isn&apos;t valid. Please reach out to your stylist.</p>
    );
  }
  if (done || info.status === "submitted") {
    return shell(
      <div className="text-center">
        <h1 className="font-serif text-2xl text-ivory mb-3">Thank you!</h1>
        <p className="text-beige/80">
          {done ? "Your review means the world to us." : "We've already received your review. Thank you!"}
        </p>
      </div>
    );
  }

  const first = info.bride_name.split(" ")[0];
  return shell(
    <div className="bg-ivory rounded-xl p-8">
      <h1 className="font-serif text-2xl text-charcoal mb-1">How was your experience, {first}?</h1>
      <p className="text-sm text-charcoal/60 mb-6">
        Congratulations again! Would you share a few words about working with {info.studio_name}?
      </p>
      <form onSubmit={submit} className="space-y-5">
        <div className="hidden" aria-hidden="true">
          <label>
            Company
            <input tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
          </label>
        </div>

        <div>
          <p className="text-sm mb-2">Your rating</p>
          <div className="flex gap-1" onMouseLeave={() => setHoverStar(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                onClick={() => setRating(n)}
                onMouseEnter={() => setHoverStar(n)}
                aria-label={`${n} star${n === 1 ? "" : "s"}`}
                className={`text-4xl leading-none ${n <= (hoverStar || rating) ? "text-charcoal" : "text-charcoal/20"}`}
              >
                ★
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className="block text-sm mb-1">Your review</label>
          <textarea
            rows={5}
            className={inputCls}
            placeholder="What did you love? How did you feel on your wedding day?"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={2000}
          />
        </div>

        <div>
          <label className="block text-sm mb-1">Name to show</label>
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} maxLength={80} />
        </div>

        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={ok} onChange={(e) => setOk(e.target.checked)} />
          <span>{info.studio_name} may share my review on their website.</span>
        </label>

        {error && <p className="text-sm text-red-600">{error}</p>}
        <button
          type="submit"
          disabled={submitting}
          className="w-full bg-charcoal text-ivory rounded-md py-2.5 hover:bg-charcoal/90 disabled:opacity-50 uppercase text-xs tracking-widest-lg"
        >
          {submitting ? "Sending..." : "Send review"}
        </button>
      </form>
    </div>
  );
}
