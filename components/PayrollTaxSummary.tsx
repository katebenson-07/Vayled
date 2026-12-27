"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { format, parseISO } from "date-fns";
import { supabase } from "@/lib/supabaseClient";
import { Stylist } from "@/lib/types";

export type TaxRow = {
  stylistId: string;
  brideName: string;
  weddingDate: string | null;
  cut: number;
  paid: boolean;
  paidAt: string | null;
  role: "lead" | "assist";
};

type TaxDoc = { id: string; stylist_id: string; file_path: string; file_name: string | null; received_on: string };

const BUCKET = "contractor-tax-forms";

function money(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}
function csvCell(v: string | number) {
  const s = String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
function download(name: string, lines: (string | number)[][]) {
  const csv = lines.map((l) => l.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}
/** The tax year a payout counts in = the year it was actually paid. */
function paidYear(r: TaxRow): number | null {
  const d = r.paidAt ?? r.weddingDate;
  return d ? new Date(d).getFullYear() : null;
}
function paidDate(r: TaxRow): string {
  const d = r.paidAt ?? r.weddingDate;
  return d ? format(new Date(d), "MMM d, yyyy") : "";
}

/** Payroll > Tax summary: what each contractor was paid in a year, plus their W-9s. */
export default function PayrollTaxSummary({ rows, stylists }: { rows: TaxRow[]; stylists: Stylist[] }) {
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);
  const [docs, setDocs] = useState<TaxDoc[]>([]);
  const [studioName, setStudioName] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const uploadFor = useRef<string | null>(null);

  async function loadDocs() {
    const { data, error } = await supabase.from("stylist_tax_docs").select("*").order("created_at");
    if (error) setMsg({ kind: "error", text: "W-9 storage isn't set up yet. Run tax-forms-setup.sql in Supabase." });
    setDocs((data as TaxDoc[]) ?? []);
  }
  useEffect(() => {
    loadDocs();
    supabase
      .from("studio_settings")
      .select("studio_name")
      .maybeSingle()
      .then(({ data }) => setStudioName(data?.studio_name ?? ""));
  }, []);

  const years = useMemo(() => {
    const set = new Set<number>([thisYear]);
    rows.forEach((r) => {
      if (r.paid) {
        const y = paidYear(r);
        if (y) set.add(y);
      }
    });
    return Array.from(set).sort((a, b) => b - a);
  }, [rows, thisYear]);

  const contractors = stylists.filter((s) => s.is_1099);
  const summary = contractors
    .map((s) => {
      const jobs = rows
        .filter((r) => r.stylistId === s.id && r.paid && paidYear(r) === year)
        .sort((a, b) => (a.paidAt ?? a.weddingDate ?? "").localeCompare(b.paidAt ?? b.weddingDate ?? ""));
      return { stylist: s, jobs, total: jobs.reduce((sum, j) => sum + j.cut, 0), doc: docs.find((d) => d.stylist_id === s.id) };
    })
    .filter((x) => x.total > 0 || x.doc || x.stylist.active)
    .sort((a, b) => b.total - a.total);
  const grandTotal = summary.reduce((sum, x) => sum + x.total, 0);

  function chooseFile(stylistId: string) {
    uploadFor.current = stylistId;
    fileRef.current?.click();
  }

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    const stylistId = uploadFor.current;
    if (!file || !stylistId) return;
    setMsg(null);
    if (!/pdf|png|jpe?g/i.test(file.type)) {
      setMsg({ kind: "error", text: "Please upload a PDF, PNG, or JPG." });
      return;
    }
    if (file.size > 10 * 1024 * 1024) {
      setMsg({ kind: "error", text: "That file is over 10 MB." });
      return;
    }
    setBusyId(stylistId);
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user?.id;
    if (!uid) return;
    const safe = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
    const path = `${uid}/${stylistId}/${crypto.randomUUID()}-${safe}`;
    const { error: upErr } = await supabase.storage.from(BUCKET).upload(path, file, { contentType: file.type });
    if (upErr) {
      setBusyId(null);
      setMsg({ kind: "error", text: `Upload failed: ${upErr.message}` });
      return;
    }
    const old = docs.find((d) => d.stylist_id === stylistId);
    const { error: rowErr } = await supabase
      .from("stylist_tax_docs")
      .insert({ studio_id: uid, stylist_id: stylistId, file_path: path, file_name: file.name });
    if (rowErr) {
      await supabase.storage.from(BUCKET).remove([path]);
      setBusyId(null);
      setMsg({ kind: "error", text: `Couldn't save: ${rowErr.message}` });
      return;
    }
    if (old) {
      await supabase.storage.from(BUCKET).remove([old.file_path]);
      await supabase.from("stylist_tax_docs").delete().eq("id", old.id);
    }
    setBusyId(null);
    setMsg({ kind: "ok", text: "W-9 saved." });
    loadDocs();
  }

  async function view(d: TaxDoc) {
    const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(d.file_path, 300);
    if (error || !data) {
      setMsg({ kind: "error", text: "Couldn't open that file." });
      return;
    }
    window.open(data.signedUrl, "_blank", "noopener");
  }

  async function remove(d: TaxDoc) {
    if (!confirm("Delete this W-9? This can't be undone.")) return;
    await supabase.storage.from(BUCKET).remove([d.file_path]);
    await supabase.from("stylist_tax_docs").delete().eq("id", d.id);
    loadDocs();
  }

  function downloadSummary() {
    download(`contractor-payments-${year}-summary.csv`, [
      ["Contractor", "Email", "Jobs paid", `Total paid in ${year}`, "W-9 on file"],
      ...summary.map((x) => [x.stylist.name, x.stylist.email ?? "", x.jobs.length, x.total.toFixed(2), x.doc ? "Yes" : "No"]),
      ["Total", "", summary.reduce((n, x) => n + x.jobs.length, 0), grandTotal.toFixed(2), ""],
    ]);
  }
  function downloadDetails() {
    download(`contractor-payments-${year}-details.csv`, [
      ["Contractor", "Email", "Date paid", "Client", "Wedding date", "Role", "Amount"],
      ...summary.flatMap((x) =>
        x.jobs.map((j) => [
          x.stylist.name,
          x.stylist.email ?? "",
          paidDate(j),
          j.brideName,
          j.weddingDate ?? "",
          j.role === "lead" ? "Lead" : "Assist",
          j.cut.toFixed(2),
        ])
      ),
    ]);
  }
  function printReport() {
    const body = summary
      .filter((x) => x.total > 0)
      .map(
        (x) => `<h3>${esc(x.stylist.name)}${x.stylist.email ? ` <small>${esc(x.stylist.email)}</small>` : ""}</h3>
<table><tr><th>Date paid</th><th>Client</th><th>Role</th><th class="r">Amount</th></tr>
${x.jobs.map((j) => `<tr><td>${esc(paidDate(j))}</td><td>${esc(j.brideName)}</td><td>${j.role === "lead" ? "Lead" : "Assist"}</td><td class="r">${money(j.cut)}</td></tr>`).join("")}
<tr class="t"><td colspan="3">Total paid in ${year}</td><td class="r">${money(x.total)}</td></tr></table>
<p class="w9">W-9 on file: ${x.doc ? "Yes" : "No"}</p>`
      )
      .join("");
    const w = window.open("", "_blank");
    if (!w) return;
    w.document.write(`<!DOCTYPE html><html><head><title>Contractor payments ${year}</title><style>
body{font-family:Georgia,serif;color:#1c1b1b;max-width:760px;margin:32px auto;padding:0 20px}
h1{font-size:22px;margin:0 0 4px} h3{margin:28px 0 6px;font-size:16px} small{color:#777;font-weight:normal;font-size:12px}
table{width:100%;border-collapse:collapse;font-size:13px} th,td{padding:6px 8px;border-bottom:1px solid #ddd;text-align:left}
.r{text-align:right} .t td{font-weight:bold;border-top:2px solid #333} .w9{font-size:12px;color:#555}
.note{font-size:12px;color:#666;margin-top:32px;border-top:1px solid #ddd;padding-top:12px}
</style></head><body>
<h1>${esc(studioName || "Contractor payments")}</h1>
<p>Contractor payments summary, ${year}. Total paid: <b>${money(grandTotal)}</b></p>
${body || "<p>No contractor payments recorded for this year.</p>"}
<p class="note">Prepared from payouts marked paid in Vayled. This is a summary to share with your tax professional, not an official IRS form.</p>
<script>window.onload=function(){window.print()}</script></body></html>`);
    w.document.close();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className="font-serif text-xl mb-1">Contractor tax summary</h2>
          <p className="text-sm text-charcoal/60 max-w-2xl">
            What each 1099 contractor was paid in a year, based on the jobs you marked paid, with their W-9 on file. Hand
            it to your tax consultant at tax time.
          </p>
        </div>
        <label className="text-sm">
          <span className="block text-charcoal/60 mb-1">Tax year</span>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="border border-charcoal/20 rounded-md px-3 py-1.5 bg-white"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="bg-white border border-charcoal/10 rounded-xl p-5 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs text-charcoal/50 uppercase tracking-wide mb-1">Total paid to contractors in {year}</p>
          <p className="font-serif text-2xl">{money(grandTotal)}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button onClick={printReport} className="bg-charcoal text-ivory rounded-md px-4 py-2 text-xs uppercase tracking-widest-lg hover:opacity-90">
            Print / save PDF
          </button>
          <button onClick={downloadSummary} className="border border-charcoal/25 rounded-md px-4 py-2 text-xs uppercase tracking-widest-lg hover:bg-charcoal/5">
            Summary CSV
          </button>
          <button onClick={downloadDetails} className="border border-charcoal/25 rounded-md px-4 py-2 text-xs uppercase tracking-widest-lg hover:bg-charcoal/5">
            Details CSV
          </button>
        </div>
      </div>

      <input ref={fileRef} type="file" accept="application/pdf,image/png,image/jpeg" onChange={upload} className="hidden" />
      {msg && <p className={`text-sm ${msg.kind === "ok" ? "text-gold" : "text-red-700"}`}>{msg.text}</p>}

      {summary.length === 0 ? (
        <p className="text-sm text-charcoal/60">No 1099 contractors yet. Add them on the Stylists page.</p>
      ) : (
        <div className="space-y-3">
          {summary.map(({ stylist, jobs, total, doc }) => (
            <div key={stylist.id} className="bg-white border border-charcoal/10 rounded-xl overflow-hidden">
              <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div>
                  <p className="font-medium">{stylist.name}</p>
                  <p className="text-xs text-charcoal/50">
                    {stylist.email || "No email"} · {jobs.length} job{jobs.length === 1 ? "" : "s"} paid in {year}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3 text-sm">
                  <span className="font-serif text-lg">{money(total)}</span>
                  {doc ? (
                    <span className="text-xs bg-green-50 text-green-700 border border-green-200 rounded-full px-2.5 py-1">
                      W-9 on file
                    </span>
                  ) : (
                    <span className="text-xs bg-red-50 text-red-700 border border-red-200 rounded-full px-2.5 py-1">
                      W-9 missing
                    </span>
                  )}
                  {doc && (
                    <>
                      <button onClick={() => view(doc)} className="underline underline-offset-4 text-charcoal/70 hover:text-charcoal">
                        View
                      </button>
                      <button onClick={() => remove(doc)} className="text-red-700 hover:underline">
                        Delete
                      </button>
                    </>
                  )}
                  <button
                    onClick={() => chooseFile(stylist.id)}
                    disabled={busyId === stylist.id}
                    className="border border-charcoal/25 rounded-md px-3 py-1 text-xs uppercase tracking-widest-lg hover:bg-charcoal/5 disabled:opacity-50"
                  >
                    {busyId === stylist.id ? "Uploading..." : doc ? "Replace W-9" : "Upload W-9"}
                  </button>
                  {jobs.length > 0 && (
                    <button
                      onClick={() => setOpenId(openId === stylist.id ? null : stylist.id)}
                      className="text-xs text-charcoal/60 hover:text-charcoal"
                    >
                      {openId === stylist.id ? "Hide jobs" : "Show jobs"}
                    </button>
                  )}
                </div>
              </div>
              {openId === stylist.id && (
                <div className="border-t border-charcoal/10 divide-y divide-charcoal/10 text-sm">
                  {jobs.map((j, i) => (
                    <div key={i} className="flex justify-between gap-3 px-4 py-2">
                      <span>
                        {j.brideName}
                        <span className="text-charcoal/50 ml-2">
                          {j.weddingDate ? format(parseISO(j.weddingDate), "MMM d, yyyy") : ""}
                        </span>
                      </span>
                      <span className="text-charcoal/60">
                        Paid {paidDate(j)} · {money(j.cut)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      <div className="text-xs text-charcoal/50 space-y-1 max-w-3xl">
        <p>
          W-9s include Social Security or tax ID numbers, so they&apos;re stored privately and only your account can open
          them. Vayled never reads or shares them.
        </p>
        <p>
          This is a payments summary, not an official 1099. Ask your tax consultant which contractors need a 1099 for the
          year, since the IRS dollar threshold can change. Vayled isn&apos;t a tax advisor.
        </p>
      </div>
    </div>
  );
}
