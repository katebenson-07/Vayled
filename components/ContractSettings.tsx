"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { buildContractSections, ContractDetails, DEFAULT_CONTRACT_DETAILS, mergeDetails } from "@/lib/contractDetails";

const inputCls =
  "w-full border border-charcoal/20 rounded-md px-3 py-2 text-sm focus:outline-none focus:border-charcoal/30";

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block text-sm">
      <span className="block text-charcoal/70 mb-1">{label}</span>
      {children}
      {hint && <span className="block text-xs text-charcoal/50 mt-1">{hint}</span>}
    </label>
  );
}

export default function ContractSettings() {
  const [d, setD] = useState<ContractDetails>(DEFAULT_CONTRACT_DETAILS);
  const [studioId, setStudioId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      setStudioId(uid);
      if (uid) {
        const { data } = await supabase.from("studio_settings").select("contract_details").eq("studio_id", uid).maybeSingle();
        setD(mergeDetails(data?.contract_details));
      }
      setLoading(false);
    })();
  }, []);

  function set<K extends keyof ContractDetails>(key: K, value: ContractDetails[K]) {
    setD((x) => ({ ...x, [key]: value }));
  }
  const num = (v: string) => Math.max(0, Math.round(Number(v) || 0));

  async function saveDetails(): Promise<boolean> {
    if (!studioId) return false;
    const { data: existing } = await supabase.from("studio_settings").select("studio_id").eq("studio_id", studioId).maybeSingle();
    const { error } = existing
      ? await supabase.from("studio_settings").update({ contract_details: d }).eq("studio_id", studioId)
      : await supabase.from("studio_settings").insert({ studio_id: studioId, contract_details: d });
    if (error) {
      setMsg({ kind: "error", text: "Couldn't save. Make sure the contract SQL has been run in Supabase." });
      return false;
    }
    return true;
  }

  async function saveAndApply() {
    if (!d.signature_name.trim() || !d.signature_authorized) {
      setMsg({ kind: "error", text: "Type your signature and tick the box that authorizes it first." });
      return;
    }
    if (
      !window.confirm(
        "This rebuilds your contract template from these answers, replacing the sections in it now. Anything you edited by hand in the template will be replaced. Continue?"
      )
    )
      return;
    setBusy(true);
    setMsg(null);
    if (!(await saveDetails())) {
      setBusy(false);
      return;
    }
    const sections = buildContractSections(d);
    const { data: tpl } = await supabase.from("contract_templates").select("id").maybeSingle();
    const { error } = tpl
      ? await supabase.from("contract_templates").update({ sections, updated_at: new Date().toISOString() }).eq("id", tpl.id)
      : await supabase.from("contract_templates").insert({ studio_id: studioId, sections, body: "" });
    setBusy(false);
    setMsg(
      error
        ? { kind: "error", text: "Saved your details, but couldn't update the contract template." }
        : { kind: "ok", text: "Saved. Your contract now uses these details, and your signature is added to every contract you send." }
    );
  }

  if (loading) return <p className="text-charcoal/60 text-sm">Loading...</p>;

  return (
    <div className="space-y-8">
      <div>
        <h2 className="font-serif text-lg mb-1">Contract</h2>
        <p className="text-sm text-charcoal/60">
          Fill in your details once. They are typed into the contract wording for you, and your signature is added to
          every contract before it goes to a bride. You can still fine-tune the wording afterward in{" "}
          <Link href="/contracts" className="text-gold hover:underline">
            Contract template
          </Link>
          .
        </p>
      </div>

      <section className="space-y-4">
        <h3 className="text-xs uppercase tracking-[0.2em] text-wine">Who the contract is from</h3>
        <div className="grid md:grid-cols-2 gap-4">
          <Field label="Name on the contract" hint="Your legal or business name. Leave blank to use your studio name.">
            <input className={inputCls} value={d.legal_name} onChange={(e) => set("legal_name", e.target.value)} />
          </Field>
          <Field label="Business address or city & state">
            <input className={inputCls} value={d.address} onChange={(e) => set("address", e.target.value)} placeholder="Newport, RI" />
          </Field>
          <Field label="Governing law" hint="Whose laws apply if there's a dispute.">
            <input className={inputCls} value={d.governing_law} onChange={(e) => set("governing_law", e.target.value)} placeholder="the State of Rhode Island" />
          </Field>
          <Field label="Ways you accept payment">
            <input className={inputCls} value={d.payment_methods} onChange={(e) => set("payment_methods", e.target.value)} placeholder="Venmo @yourname, Zelle, card, or check" />
          </Field>
        </div>
      </section>

      <section className="space-y-4">
        <h3 className="text-xs uppercase tracking-[0.2em] text-wine">Timing &amp; policies</h3>
        <div className="grid md:grid-cols-3 gap-4">
          <Field label="Balance due (days before wedding)">
            <input type="number" min={0} className={inputCls} value={d.balance_due_days} onChange={(e) => set("balance_due_days", num(e.target.value))} />
          </Field>
          <Field label="Final head count due (days before)">
            <input type="number" min={0} className={inputCls} value={d.headcount_days} onChange={(e) => set("headcount_days", num(e.target.value))} />
          </Field>
          <Field label="Full total due if she cancels within (days)">
            <input type="number" min={0} className={inputCls} value={d.cancel_days} onChange={(e) => set("cancel_days", num(e.target.value))} />
          </Field>
          <Field label="Preview at least (weeks before)">
            <input type="number" min={1} className={inputCls} value={d.preview_weeks} onChange={(e) => set("preview_weeks", num(e.target.value))} />
          </Field>
          <Field label="Deposit can move to a new date within (months)">
            <input type="number" min={0} className={inputCls} value={d.reschedule_months} onChange={(e) => set("reschedule_months", num(e.target.value))} />
          </Field>
          <Field label="Late-arrival rate (per hour)">
            <input className={inputCls} value={d.hourly_rate} onChange={(e) => set("hourly_rate", e.target.value)} placeholder="$75" />
          </Field>
        </div>
        <Field label="Travel policy" hint="Optional. Added to the Location & Travel section.">
          <input className={inputCls} value={d.travel_policy} onChange={(e) => set("travel_policy", e.target.value)} placeholder="Travel beyond 30 miles is $1 per mile." />
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={d.photo_release} onChange={(e) => set("photo_release", e.target.checked)} />
          Include a photo release (lets you share photos of her look)
        </label>
        <Field label="Anything else to add" hint="Optional. Becomes its own &quot;Additional Terms&quot; section.">
          <textarea rows={4} className={inputCls} value={d.extra_terms} onChange={(e) => set("extra_terms", e.target.value)} />
        </Field>
      </section>

      <section className="space-y-4">
        <h3 className="text-xs uppercase tracking-[0.2em] text-wine">Your signature</h3>
        <Field label="Type your full name">
          <input className={inputCls} value={d.signature_name} onChange={(e) => set("signature_name", e.target.value)} placeholder="Kate Benson" />
        </Field>
        <div className="border border-charcoal/15 bg-ivory px-6 py-5">
          <p className="font-signature text-6xl text-charcoal min-h-[4rem] leading-none">{d.signature_name || "Your signature"}</p>
          <div className="border-t border-charcoal/40 mt-2 pt-1 text-[10px] uppercase tracking-[0.2em] text-charcoal/50">
            Stylist signature
          </div>
        </div>
        <label className="flex gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={d.signature_authorized} onChange={(e) => set("signature_authorized", e.target.checked)} />
          <span>I agree that my typed name is my signature and may be added to every contract I send.</span>
        </label>
      </section>

      {msg && <p className={`text-sm ${msg.kind === "ok" ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
      <button
        onClick={saveAndApply}
        disabled={busy}
        className="bg-wine text-ivory px-6 py-3 text-xs uppercase tracking-[0.2em] disabled:opacity-50 hover:bg-wine/90"
      >
        {busy ? "Saving..." : "Save & update my contract"}
      </button>
    </div>
  );
}
