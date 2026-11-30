"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { EmailTemplate } from "@/lib/types";
import { DEFAULT_TEMPLATES } from "@/lib/emailTemplates";
import { MERGE_FIELD_HELP } from "@/lib/merge";

/** Create, edit and remove the studio's reusable email templates (lives in Settings). */
export default function EmailTemplateLibrary() {
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<EmailTemplate | null>(null);
  const [form, setForm] = useState({ name: "", subject: "", body: "" });

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      const studio_id = userData.user?.id;
      let { data } = await supabase.from("email_templates").select("*").order("created_at");
      if (!data || data.length === 0) {
        const { data: inserted } = await supabase
          .from("email_templates")
          .insert(DEFAULT_TEMPLATES.map((t) => ({ ...t, studio_id })))
          .select();
        data = inserted ?? [];
      }
      setTemplates((data as EmailTemplate[]) ?? []);
      setLoading(false);
    }
    load();
  }, []);

  function startEdit(t: EmailTemplate | null) {
    setEditing(t);
    setForm(t ? { name: t.name, subject: t.subject, body: t.body } : { name: "", subject: "", body: "" });
  }

  async function saveTemplate() {
    const { data: userData } = await supabase.auth.getUser();
    const studio_id = userData.user?.id;
    if (editing) {
      await supabase.from("email_templates").update(form).eq("id", editing.id);
      setTemplates(templates.map((t) => (t.id === editing.id ? { ...t, ...form } : t)));
    } else {
      const { data } = await supabase.from("email_templates").insert({ ...form, studio_id }).select().single();
      if (data) setTemplates([...templates, data as EmailTemplate]);
    }
    setEditing(null);
    setForm({ name: "", subject: "", body: "" });
  }

  // Replaces the recommended templates (matched by name) with the latest wording
  // and adds any new ones. Templates you wrote yourself are left alone.
  async function loadRecommended() {
    if (
      !window.confirm(
        "Update to Vayled's latest recommended templates? Templates with the same names will be replaced with the new wording, and any new ones added. Templates you created yourself are kept."
      )
    )
      return;
    const { data: userData } = await supabase.auth.getUser();
    const studio_id = userData.user?.id;
    const next = [...templates];
    for (const d of DEFAULT_TEMPLATES) {
      const existing = next.find((t) => t.name === d.name);
      if (existing) {
        await supabase.from("email_templates").update({ subject: d.subject, body: d.body }).eq("id", existing.id);
        existing.subject = d.subject;
        existing.body = d.body;
      } else {
        const { data } = await supabase.from("email_templates").insert({ ...d, studio_id }).select().single();
        if (data) next.push(data as EmailTemplate);
      }
    }
    setTemplates([...next]);
  }

  async function removeTemplate(id: string) {
    await supabase.from("email_templates").delete().eq("id", id);
    setTemplates(templates.filter((t) => t.id !== id));
  }

  if (loading) return <p className="text-charcoal/60">Loading...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-serif text-lg">Email templates</h2>
        <div className="flex gap-2">
          <button onClick={loadRecommended} className="border border-charcoal/20 rounded-md px-4 py-2 text-sm">
            Load recommended
          </button>
          <button onClick={() => startEdit(null)} className="bg-charcoal text-ivory rounded-md px-4 py-2 text-sm hover:bg-charcoal/90">
            New template
          </button>
        </div>
      </div>
      <p className="text-charcoal/60 text-xs mb-4">{MERGE_FIELD_HELP}</p>

      {editing !== null || form.name ? (
        <div className="border border-charcoal/10 rounded-md p-4 mb-4 space-y-3 text-sm">
          <input
            className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
            placeholder="Template name"
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
          />
          <input
            className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
            placeholder="Subject"
            value={form.subject}
            onChange={(e) => setForm({ ...form, subject: e.target.value })}
          />
          <textarea
            className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
            rows={6}
            placeholder="Body"
            value={form.body}
            onChange={(e) => setForm({ ...form, body: e.target.value })}
          />
          <div className="flex gap-2">
            <button onClick={saveTemplate} className="bg-charcoal text-ivory rounded-md px-4 py-2 hover:bg-charcoal/90">
              Save
            </button>
            <button
              onClick={() => {
                setEditing(null);
                setForm({ name: "", subject: "", body: "" });
              }}
              className="border border-charcoal/20 rounded-md px-4 py-2"
            >
              Cancel
            </button>
          </div>
        </div>
      ) : null}

      <div className="space-y-2 text-sm">
        {templates.map((t) => (
          <div key={t.id} className="flex items-center justify-between border-b border-charcoal/10 pb-2">
            <div>
              <p className="font-medium">{t.name}</p>
              <p className="text-charcoal/60 text-xs">{t.subject}</p>
            </div>
            <div className="flex gap-3">
              <button onClick={() => startEdit(t)} className="text-gold">
                Edit
              </button>
              <button onClick={() => removeTemplate(t.id)} className="text-red-600">
                Remove
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
