"use client";

import { useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { DOCUMENT_BUCKET, MAX_DOCUMENT_BYTES, StudioDocument, documentUrl } from "@/lib/documents";

function prettySize(n: number | null) {
  if (!n) return "";
  return n > 1024 * 1024 ? `${(n / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`;
}

/** Settings > Inquiry Form: the studio's PDF library (pricing guide, prep guide, etc.). */
export default function DocumentsManager() {
  const [docs, setDocs] = useState<StudioDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  async function load() {
    const { data, error } = await supabase.from("studio_documents").select("*").order("created_at");
    if (error) setMsg({ kind: "error", text: "PDF library isn't set up yet. Run documents-setup.sql in Supabase." });
    setDocs((data as StudioDocument[]) ?? []);
    setLoading(false);
  }
  useEffect(() => {
    load();
  }, []);

  async function upload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setMsg(null);
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      setMsg({ kind: "error", text: "Please choose a PDF file." });
      return;
    }
    if (file.size > MAX_DOCUMENT_BYTES) {
      setMsg({ kind: "error", text: "That file is over 10 MB. Try compressing it first." });
      return;
    }
    setBusy(true);
    const { data: userData } = await supabase.auth.getUser();
    const uid = userData.user?.id;
    if (!uid) {
      setBusy(false);
      return;
    }
    const path = `${uid}/${crypto.randomUUID()}.pdf`;
    const { error: upErr } = await supabase.storage
      .from(DOCUMENT_BUCKET)
      .upload(path, file, { contentType: "application/pdf" });
    if (upErr) {
      setBusy(false);
      setMsg({ kind: "error", text: `Upload failed: ${upErr.message}` });
      return;
    }
    const { error: rowErr } = await supabase.from("studio_documents").insert({
      studio_id: uid,
      name: file.name.replace(/\.pdf$/i, ""),
      file_path: path,
      size_bytes: file.size,
    });
    setBusy(false);
    if (rowErr) {
      await supabase.storage.from(DOCUMENT_BUCKET).remove([path]);
      setMsg({ kind: "error", text: `Couldn't save: ${rowErr.message}` });
      return;
    }
    setMsg({ kind: "ok", text: "Uploaded." });
    load();
  }

  async function patch(id: string, changes: Partial<StudioDocument>) {
    setDocs((ds) => ds.map((d) => (d.id === id ? { ...d, ...changes } : d)));
    await supabase.from("studio_documents").update(changes).eq("id", id);
  }

  async function remove(d: StudioDocument) {
    if (!confirm(`Delete "${d.name}"? Links you've already sent will stop working.`)) return;
    await supabase.storage.from(DOCUMENT_BUCKET).remove([d.file_path]);
    await supabase.from("studio_documents").delete().eq("id", d.id);
    load();
  }

  return (
    <section className="bg-white border border-charcoal/10 rounded-xl p-6">
      <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50 mb-1">PDF guides</h2>
      <p className="text-charcoal/60 text-sm mb-4">
        Upload PDFs like your pricing guide, bridal preview prep, or wedding week checklist. Turn on &ldquo;Show on
        inquiry form&rdquo; for the ones brides should see right away. For the rest, pick them when you send an email
        from the Emails page.
      </p>

      {loading ? (
        <p className="text-sm text-charcoal/60">Loading...</p>
      ) : docs.length === 0 ? (
        <p className="text-sm text-charcoal/60 mb-4">No PDFs yet.</p>
      ) : (
        <div className="divide-y divide-charcoal/10 mb-4">
          {docs.map((d) => (
            <div key={d.id} className="py-3 flex flex-wrap items-center gap-3">
              <input
                defaultValue={d.name}
                onBlur={(e) => e.target.value.trim() && e.target.value !== d.name && patch(d.id, { name: e.target.value.trim() })}
                className="flex-1 min-w-[180px] border border-charcoal/20 rounded-md px-3 py-1.5 text-sm"
              />
              <span className="text-xs text-charcoal/50">{prettySize(d.size_bytes)}</span>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={d.show_on_inquiry}
                  onChange={(e) => patch(d.id, { show_on_inquiry: e.target.checked })}
                />
                Show on inquiry form
              </label>
              <label className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={!!d.show_on_site}
                  onChange={(e) => patch(d.id, { show_on_site: e.target.checked })}
                />
                Show on website
              </label>
              <a
                href={documentUrl(d.file_path)}
                target="_blank"
                rel="noreferrer"
                className="text-sm underline underline-offset-4 text-charcoal/70 hover:text-charcoal"
              >
                View
              </a>
              <button onClick={() => remove(d)} className="text-sm text-red-700 hover:underline">
                Delete
              </button>
            </div>
          ))}
        </div>
      )}

      <input ref={fileRef} type="file" accept="application/pdf,.pdf" onChange={upload} className="hidden" />
      <div className="flex items-center gap-3">
        <button
          onClick={() => fileRef.current?.click()}
          disabled={busy}
          className="bg-charcoal text-ivory rounded-md px-5 py-2 text-xs uppercase tracking-widest-lg disabled:opacity-50 hover:opacity-90"
        >
          {busy ? "Uploading..." : "Upload PDF"}
        </button>
        <span className="text-xs text-charcoal/50">PDF only, up to 10 MB</span>
        {msg && <span className={`text-sm ${msg.kind === "ok" ? "text-gold" : "text-red-700"}`}>{msg.text}</span>}
      </div>
    </section>
  );
}
