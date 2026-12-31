"use client";

import { useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/components/Logo";

const FEATURES = [
  "Inquiries & inbox",
  "Quotes & contracts",
  "Invoices & payments",
  "Calendar",
  "Availability page",
  "Emails & templates",
  "Timeline builder",
  "Stylist logins",
  "Payroll & expenses",
  "Analytics",
];

const inputCls =
  "w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30 text-sm";

function Scale({ value, onChange, low, high }: { value: number | null; onChange: (n: number) => void; low: string; high: string }) {
  return (
    <div>
      <div className="flex gap-2">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            onClick={() => onChange(n)}
            aria-pressed={value === n}
            className={`h-10 w-10 rounded-full border text-sm transition-colors ${
              value === n ? "bg-charcoal text-ivory border-charcoal" : "border-charcoal/25 text-charcoal hover:bg-charcoal/5"
            }`}
          >
            {n}
          </button>
        ))}
      </div>
      <div className="flex justify-between text-xs text-charcoal/50 mt-1 max-w-[13.5rem]">
        <span>{low}</span>
        <span>{high}</span>
      </div>
    </div>
  );
}

export default function FeedbackPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [overall, setOverall] = useState<number | null>(null);
  const [ease, setEase] = useState<number | null>(null);
  const [features, setFeatures] = useState<string[]>([]);
  const [love, setLove] = useState("");
  const [frustrating, setFrustrating] = useState("");
  const [missing, setMissing] = useState("");
  const [priceFair, setPriceFair] = useState("");
  const [priceComment, setPriceComment] = useState("");
  const [websiteInterest, setWebsiteInterest] = useState("");
  const [websiteNeeds, setWebsiteNeeds] = useState<string[]>([]);
  const [websiteComment, setWebsiteComment] = useState("");
  const [bugs, setBugs] = useState("");
  const [okToContact, setOkToContact] = useState(false);
  const [company, setCompany] = useState(""); // honeypot
  const [loadedAt] = useState(() => Date.now());
  const [submitting, setSubmitting] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    if (company.trim() !== "" || Date.now() - loadedAt < 3000) {
      setDone(true);
      return;
    }
    if (!overall) {
      setError("Please give Vayled an overall rating.");
      return;
    }
    setSubmitting(true);
    const base = {
      name: name.trim() || null,
      email: email.trim() || null,
      overall,
      ease_of_setup: ease,
      features_used: features,
      love: love.trim() || null,
      frustrating: frustrating.trim() || null,
      missing: missing.trim() || null,
      price_fair: priceFair || null,
      price_comment: priceComment.trim() || null,
      bugs: bugs.trim() || null,
      ok_to_contact: okToContact,
    };
    let { error: insertError } = await supabase.from("beta_feedback").insert({
      ...base,
      website_interest: websiteInterest || null,
      website_needs: websiteNeeds,
      website_comment: websiteComment.trim() || null,
    });
    // If the website columns haven't been added to the database yet, don't lose the feedback.
    if (insertError && /website_/i.test(insertError.message)) {
      ({ error: insertError } = await supabase.from("beta_feedback").insert(base));
    }
    setSubmitting(false);
    if (insertError) {
      console.error("feedback submit failed:", insertError);
      setError("Something went wrong sending your feedback. Please try again.");
      return;
    }
    setDone(true);
  }

  if (done) {
    return (
      <div className="min-h-screen bg-charcoal flex items-center justify-center p-6">
        <div className="w-full max-w-md text-center">
          <Logo size="md" className="text-ivory justify-center mb-6" />
          <h1 className="font-serif text-2xl text-ivory mb-3">Thank you!</h1>
          <p className="text-beige/80">
            Your feedback means so much. I read every response and it directly shapes what gets built next.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-charcoal flex items-center justify-center p-6">
      <div className="w-full max-w-lg">
        <div className="text-center mb-8">
          <Logo size="md" className="text-ivory justify-center mb-3" />
          <p className="text-xs uppercase tracking-widest-lg text-beige/70">Beta feedback</p>
        </div>
        <div className="bg-ivory rounded-xl p-8">
          <h1 className="font-serif text-2xl text-charcoal mb-1">How is Vayled working for you?</h1>
          <p className="text-sm text-charcoal/60 mb-6">
            Thank you for being one of the first to try it. Honest answers help most, including the not-so-nice ones. It
            takes about 3 minutes.
          </p>
          <form onSubmit={handleSubmit} className="space-y-6">
            <div className="hidden" aria-hidden="true">
              <label>
                Company
                <input tabIndex={-1} autoComplete="off" value={company} onChange={(e) => setCompany(e.target.value)} />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-sm mb-1">Name (optional)</label>
                <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
              </div>
              <div>
                <label className="block text-sm mb-1">Email (optional)</label>
                <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} />
              </div>
            </div>

            <div>
              <label className="block text-sm mb-2">Overall, how would you rate Vayled so far?</label>
              <Scale value={overall} onChange={setOverall} low="Not great" high="Love it" />
            </div>

            <div>
              <label className="block text-sm mb-2">How easy was it to get set up?</label>
              <Scale value={ease} onChange={setEase} low="Confusing" high="Easy" />
            </div>

            <div>
              <label className="block text-sm mb-2">Which parts have you tried?</label>
              <div className="grid grid-cols-2 gap-x-3 gap-y-1.5">
                {FEATURES.map((f) => (
                  <label key={f} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={features.includes(f)}
                      onChange={(e) => setFeatures((p) => (e.target.checked ? [...p, f] : p.filter((x) => x !== f)))}
                    />
                    {f}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <label className="block text-sm mb-1">What do you love so far?</label>
              <textarea rows={3} className={inputCls} value={love} onChange={(e) => setLove(e.target.value)} />
            </div>

            <div>
              <label className="block text-sm mb-1">What was confusing or frustrating?</label>
              <textarea
                rows={3}
                className={inputCls}
                value={frustrating}
                onChange={(e) => setFrustrating(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm mb-1">What&apos;s missing that you&apos;d want in your business?</label>
              <textarea rows={3} className={inputCls} value={missing} onChange={(e) => setMissing(e.target.value)} />
            </div>

            <div>
              <label className="block text-sm mb-2">Would $49 a month feel fair for everything Vayled does?</label>
              <div className="flex flex-wrap gap-2">
                {["Yes", "Maybe", "No"].map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setPriceFair(priceFair === o ? "" : o)}
                    aria-pressed={priceFair === o}
                    className={`rounded-full px-5 py-2 text-xs uppercase tracking-widest-lg border transition-colors ${
                      priceFair === o
                        ? "bg-charcoal text-ivory border-charcoal"
                        : "border-charcoal/25 text-charcoal hover:bg-charcoal/5"
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
              <input
                className={`${inputCls} mt-3`}
                placeholder="Anything on pricing you'd like me to know (optional)"
                value={priceComment}
                onChange={(e) => setPriceComment(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm mb-1">
                Vayled can now give you a simple website: your story, services, photos, inquiry form, and open dates on
                one page. Would you use it?
              </label>
              <div className="flex flex-wrap gap-2 mt-2">
                {["Yes", "Maybe", "No"].map((o) => (
                  <button
                    key={o}
                    type="button"
                    onClick={() => setWebsiteInterest(websiteInterest === o ? "" : o)}
                    aria-pressed={websiteInterest === o}
                    className={`rounded-full px-5 py-2 text-xs uppercase tracking-widest-lg border transition-colors ${
                      websiteInterest === o
                        ? "bg-charcoal text-ivory border-charcoal"
                        : "border-charcoal/25 text-charcoal hover:bg-charcoal/5"
                    }`}
                  >
                    {o}
                  </button>
                ))}
              </div>
              <p className="text-sm mt-4 mb-2">What would you want from it? (Pick any)</p>
              <div className="space-y-1.5">
                {[
                  "A simple Vayled page is enough for me",
                  "I'd want my own web address (like yourname.com)",
                  "I'd want more design choices and customization",
                  "I already have a website and would keep it",
                ].map((o) => (
                  <label key={o} className="flex items-center gap-2 text-sm">
                    <input
                      type="checkbox"
                      checked={websiteNeeds.includes(o)}
                      onChange={(e) =>
                        setWebsiteNeeds((p) => (e.target.checked ? [...p, o] : p.filter((x) => x !== o)))
                      }
                    />
                    {o}
                  </label>
                ))}
              </div>
              <input
                className={`${inputCls} mt-3`}
                placeholder="Anything else you'd want on a website (optional)"
                value={websiteComment}
                onChange={(e) => setWebsiteComment(e.target.value)}
              />
            </div>

            <div>
              <label className="block text-sm mb-1">Did anything break or act strange?</label>
              <textarea
                rows={3}
                className={inputCls}
                placeholder="What page were you on and what happened?"
                value={bugs}
                onChange={(e) => setBugs(e.target.value)}
              />
            </div>

            <label className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" checked={okToContact} onChange={(e) => setOkToContact(e.target.checked)} />
              <span>It&apos;s ok to reach out to me with follow-up questions.</span>
            </label>

            {error && <p className="text-sm text-red-600">{error}</p>}
            <button
              type="submit"
              disabled={submitting}
              className="w-full bg-charcoal text-ivory rounded-md py-2.5 hover:bg-charcoal/90 disabled:opacity-50 uppercase text-xs tracking-widest-lg"
            >
              {submitting ? "Sending..." : "Send feedback"}
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
