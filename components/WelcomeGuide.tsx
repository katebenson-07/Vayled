"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { isNativeApp } from "@/lib/native";

type Step = {
  eyebrow: string;
  title: string;
  body: string;
  bullets?: string[];
  cta?: { label: string; href: string };
};

function buildSteps(native: boolean): Step[] {
  return [
    {
      eyebrow: "Welcome",
      title: "Welcome to Vayled",
      body: "Vayled runs your bridal business from first inquiry to final payment. Here's a quick tour of where to start. It takes about a minute, and you can reopen it anytime from the dashboard.",
    },
    {
      eyebrow: "Step 1",
      title: "Set up your studio",
      body: "Add your studio name, logo, and contact details so everything your brides see looks like you.",
      bullets: ["Open Settings and start with Personal Information.", "This info appears on quotes, contracts, and emails."],
      cta: { label: "Open Personal Information", href: "/inquiry-settings?tab=profile" },
    },
    {
      eyebrow: "Step 2",
      title: "Add your services and contract",
      body: "Enter your services and pricing once, then set your contract details and typed signature. Quotes can't be sent until your signature is added.",
      bullets: [
        "Settings > Invoice: your services, deposit, and payment schedule.",
        "Settings > Contract: your policies and your signature. Vayled builds the contract for you.",
      ],
      cta: { label: "Open Contract settings", href: "/inquiry-settings?tab=contract" },
    },
    {
      eyebrow: "Step 3",
      title: "Start getting inquiries",
      body: "Share your inquiry form on Instagram and your website, and brides will land straight in your Inbox and Inquiries.",
      bullets: [
        "Settings > Inquiry Form: customize the form and copy your link.",
        "Business > Availability: a public calendar showing which dates you still have open.",
      ],
      cta: { label: "Open Inquiry Form", href: "/inquiry-settings?tab=inquiry" },
    },
    {
      eyebrow: "Step 4",
      title: "Add your team",
      body: "Working with other artists? Add them under Business > Stylists, set their working hours, and invite them so they get their own login and see their own schedule.",
      cta: { label: "Open Stylists", href: "/stylists" },
    },
    {
      eyebrow: "Step 5",
      title: "Book your first client",
      body: "When an inquiry comes in, turn it into a booking and send the quote and contract in one step.",
      bullets: [
        "Inquiries: reply, send a quote, or decline politely with one click.",
        "Contracts: your bride reviews, accepts, and signs online.",
        "Invoices and payments are tracked for you, and the calendar shows every appointment.",
        ...(native ? [] : ["Settings > Billing: start your free trial when you're ready."]),
      ],
      cta: { label: "Add a client", href: "/clients" },
    },
  ];
}

/**
 * First-run walkthrough. Auto-opens once for newly created accounts and can be
 * reopened any time via the `open` prop (dashboard "Getting started" button).
 */
export default function WelcomeGuide({ open, onClose }: { open?: boolean; onClose?: () => void }) {
  const [auto, setAuto] = useState(false);
  const [uid, setUid] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [native, setNative] = useState(true);

  useEffect(() => {
    setNative(isNativeApp());
    let cancelled = false;
    (async () => {
      const { data } = await supabase.auth.getUser();
      const user = data.user;
      if (!user || cancelled) return;
      setUid(user.id);
      const createdMs = user.created_at ? new Date(user.created_at).getTime() : 0;
      const isNew = Date.now() - createdMs < 30 * 24 * 60 * 60 * 1000;
      let seen = false;
      try {
        seen = localStorage.getItem(`vayled_welcome_v1_${user.id}`) === "1";
      } catch {}
      if (isNew && !seen) setAuto(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const visible = !!open || auto;
  useEffect(() => {
    if (visible) setStep(0);
  }, [visible]);

  if (!visible) return null;

  const steps = buildSteps(native);
  const s = steps[step];
  const last = step === steps.length - 1;

  function close() {
    if (uid) {
      try {
        localStorage.setItem(`vayled_welcome_v1_${uid}`, "1");
      } catch {}
    }
    setAuto(false);
    onClose?.();
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-charcoal/60" role="dialog" aria-modal="true">
      <div className="w-full max-w-lg bg-ivory rounded-xl overflow-hidden shadow-xl">
        <div className="bg-charcoal text-ivory px-8 py-6">
          <p className="text-[11px] uppercase tracking-widest-lg text-beige/70 mb-1">{s.eyebrow}</p>
          <h2 className="font-serif text-2xl">{s.title}</h2>
        </div>
        <div className="px-8 py-6">
          <p className="text-sm text-charcoal/80 leading-relaxed">{s.body}</p>
          {s.bullets && (
            <ul className="mt-4 space-y-2">
              {s.bullets.map((b) => (
                <li key={b} className="flex gap-2 text-sm text-charcoal/80">
                  <span className="text-gold mt-0.5">◆</span>
                  <span>{b}</span>
                </li>
              ))}
            </ul>
          )}
          {s.cta && (
            <Link
              href={s.cta.href}
              onClick={close}
              className="inline-block mt-5 text-sm underline underline-offset-4 text-charcoal hover:opacity-70"
            >
              {s.cta.label} →
            </Link>
          )}
        </div>
        <div className="px-8 pb-6 flex items-center justify-between">
          <div className="flex gap-1.5" aria-hidden="true">
            {steps.map((_, i) => (
              <span key={i} className={`h-1.5 w-1.5 rounded-full ${i === step ? "bg-charcoal" : "bg-charcoal/20"}`} />
            ))}
          </div>
          <div className="flex items-center gap-4">
            <button onClick={close} className="text-xs uppercase tracking-widest-lg text-charcoal/50 hover:text-charcoal">
              Skip
            </button>
            {step > 0 && (
              <button
                onClick={() => setStep(step - 1)}
                className="text-xs uppercase tracking-widest-lg text-charcoal/70 hover:text-charcoal"
              >
                Back
              </button>
            )}
            <button
              onClick={() => (last ? close() : setStep(step + 1))}
              className="bg-charcoal text-ivory rounded-md px-5 py-2 text-xs uppercase tracking-widest-lg hover:opacity-90"
            >
              {last ? "Get started" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
