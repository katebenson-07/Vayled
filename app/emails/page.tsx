"use client";

import PageTabs from "@/components/PageTabs";
import { Suspense, useEffect, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import AuthGuard from "@/components/AuthGuard";
import { supabase } from "@/lib/supabaseClient";
import { Booking, Client, EmailTemplate } from "@/lib/types";
import { buildMergeContext, applyTemplate } from "@/lib/merge";
import { sendEmail, openMailto } from "@/lib/sendEmail";
import { format } from "date-fns";
import { DEFAULT_TEMPLATES } from "@/lib/emailTemplates";
import { StudioDocument, documentLinksText } from "@/lib/documents";

type BookingWithClient = Booking & { clients: Client | null };
type SentRow = {
  id: string;
  booking_id: string | null;
  template_name: string | null;
  subject: string | null;
  sent_at: string;
  bookings: { clients: { bride_name: string } | null } | null;
};

function EmailsContent() {
  const searchParams = useSearchParams();
  const presetBooking = searchParams.get("booking");
  const presetTemplate = searchParams.get("template");

  const [tab, setTab] = useState<"compose" | "sent">("compose");
  const [bookings, setBookings] = useState<BookingWithClient[]>([]);
  const [templates, setTemplates] = useState<EmailTemplate[]>([]);
  const [sent, setSent] = useState<SentRow[]>([]);
  const [studioName, setStudioName] = useState<string | null>(null);
  const [studioContactEmail, setStudioContactEmail] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  const [bookingId, setBookingId] = useState(presetBooking ?? "");
  const [templateId, setTemplateId] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [docs, setDocs] = useState<StudioDocument[]>([]);
  const [pickedDocs, setPickedDocs] = useState<string[]>([]);
  const [sending, setSending] = useState(false);
  const [status, setStatus] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function loadSent() {
    const { data } = await supabase
      .from("sent_emails")
      .select("id, booking_id, template_name, subject, sent_at, bookings(clients(bride_name))")
      .order("sent_at", { ascending: false })
      .limit(100);
    setSent((data as unknown as SentRow[]) ?? []);
  }

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      const uid = userData.user?.id;
      let studioNameLoaded: string | null = null;
      if (uid) {
        const { data: profile } = await supabase
          .from("studio_settings")
          .select("studio_name, contact_email")
          .eq("studio_id", uid)
          .maybeSingle();
        setStudioName(profile?.studio_name ?? null);
        studioNameLoaded = profile?.studio_name ?? null;
        setStudioContactEmail(profile?.contact_email ?? null);
      }
      const [{ data: bookingData }, { data: templateData }] = await Promise.all([
        supabase.from("bookings").select("*, clients(*)").order("created_at", { ascending: false }),
        supabase.from("email_templates").select("*").order("created_at"),
      ]);
      setBookings(((bookingData as unknown as BookingWithClient[]) ?? []).filter((b) => b.clients));
      let loadedTemplates = (templateData as EmailTemplate[]) ?? [];
      // Arriving from a declined inquiry: make sure that follow-up template exists (older studios may not have it yet).
      if (presetTemplate && presetBooking && uid && !loadedTemplates.some((t) => t.name === presetTemplate)) {
        const def = DEFAULT_TEMPLATES.find((d) => d.name === presetTemplate);
        if (def) {
          const { data: created } = await supabase
            .from("email_templates")
            .insert({ ...def, studio_id: uid })
            .select()
            .single();
          if (created) loadedTemplates = [...loadedTemplates, created as EmailTemplate];
        }
      }
      setTemplates(loadedTemplates);
      const wanted = presetTemplate ? loadedTemplates.find((t) => t.name === presetTemplate) : null;
      if (wanted && presetBooking) {
        setTemplateId(wanted.id);
        const b = ((bookingData as unknown as BookingWithClient[]) ?? []).find((x) => x.id === presetBooking);
        if (b) {
          const context = buildMergeContext(b.clients, b, Number(b.contract_total), studioNameLoaded);
          setSubject(applyTemplate(wanted.subject, context));
          setBody(applyTemplate(wanted.body, context));
        }
      }
      const { data: docRows } = await supabase.from("studio_documents").select("*").order("created_at");
      setDocs((docRows as StudioDocument[]) ?? []);
      await loadSent();
      setLoading(false);
    }
    load();
  }, []);

  const selected = bookings.find((b) => b.id === bookingId) ?? null;
  const client = selected?.clients ?? null;

  // Fill subject/body from the chosen template, merged with this bride's details.
  async function applyChoice(nextBookingId: string, nextTemplateId: string) {
    const b = bookings.find((x) => x.id === nextBookingId);
    const t = templates.find((x) => x.id === nextTemplateId);
    if (!t) return;
    if (b) {
      const { data: pay } = await supabase.from("payments").select("amount").eq("booking_id", b.id);
      const paid = (pay ?? []).reduce((sum, p: { amount: number }) => sum + Number(p.amount), 0);
      const context = buildMergeContext(b.clients, b, Number(b.contract_total) - paid, studioName);
      setSubject(applyTemplate(t.subject, context));
      setBody(applyTemplate(t.body, context));
    } else {
      setSubject(t.subject);
      setBody(t.body);
    }
  }

  async function send() {
    if (!selected || !client) return;
    if (!client.email) {
      setStatus({ kind: "error", text: "This bride has no email on file." });
      return;
    }
    if (!subject.trim() || !body.trim()) {
      setStatus({ kind: "error", text: "Add a subject and a message." });
      return;
    }
    setSending(true);
    setStatus(null);
    const templateName = templates.find((t) => t.id === templateId)?.name ?? "Custom message";
    const fullBody = body + documentLinksText(docs.filter((d) => pickedDocs.includes(d.id)));
    const result = await sendEmail({
      to: client.email,
      subject,
      body: fullBody,
      replyTo: studioContactEmail,
      fromName: studioName,
      bookingId: selected.id,
      templateName,
    });
    if (result.ok) {
      setStatus({ kind: "ok", text: `Sent to ${client.email}` });
      setSubject("");
      setBody("");
      setTemplateId("");
      setPickedDocs([]);
    } else if (result.reason === "not_configured") {
      openMailto(client.email, subject, fullBody);
      const { data: userData } = await supabase.auth.getUser();
      await supabase
        .from("sent_emails")
        .insert({ studio_id: userData.user?.id, booking_id: selected.id, template_name: templateName, subject });
      setStatus({ kind: "ok", text: "Opened your email app with the message filled in." });
    } else {
      setStatus({ kind: "error", text: `Couldn't send: ${result.message ?? "unknown error"}` });
    }
    setSending(false);
    await loadSent();
  }

  if (loading) return <p className="text-charcoal/60">Loading...</p>;

  return (
    <div className="space-y-6">
      <div className="flex items-end justify-between flex-wrap gap-2">
        <div>
          <h1 className="font-script text-4xl leading-tight mb-1">Emails</h1>
          <p className="text-charcoal/60 text-sm">Write to a bride and see everything you&apos;ve sent.</p>
        </div>
        <Link href="/inquiry-settings?tab=emails" className="text-sm text-gold hover:underline">
          Edit email templates in Settings →
        </Link>
      </div>

      <PageTabs
        active={tab}
        onChange={(k) => setTab(k as "compose" | "sent")}
        tabs={[
          { key: "compose", label: "Write an email" },
          { key: "sent", label: "Sent", count: sent.length },
        ]}
      />

      {tab === "compose" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-6 space-y-4 max-w-3xl">
          <div className="grid sm:grid-cols-2 gap-4">
            <label className="text-sm">
              <span className="block text-charcoal/60 mb-1">To</span>
              <select
                value={bookingId}
                onChange={(e) => {
                  setBookingId(e.target.value);
                  if (templateId) applyChoice(e.target.value, templateId);
                }}
                className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white"
              >
                <option value="">Choose a bride…</option>
                {bookings.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.clients?.bride_name}
                    {b.clients?.wedding_date ? ` · ${b.clients.wedding_date}` : ""}
                  </option>
                ))}
              </select>
              {client && <span className="text-xs text-charcoal/50">{client.email || "No email on file"}</span>}
            </label>
            <label className="text-sm">
              <span className="block text-charcoal/60 mb-1">Start from a template</span>
              <select
                value={templateId}
                onChange={(e) => {
                  setTemplateId(e.target.value);
                  applyChoice(bookingId, e.target.value);
                }}
                className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white"
              >
                <option value="">Write my own</option>
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className="block text-sm">
            <span className="block text-charcoal/60 mb-1">Subject</span>
            <input
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
            />
          </label>
          <label className="block text-sm">
            <span className="block text-charcoal/60 mb-1">Message</span>
            <textarea
              rows={10}
              value={body}
              onChange={(e) => setBody(e.target.value)}
              className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
            />
          </label>
          <div className="text-sm">
            <span className="block text-charcoal/60 mb-1">Attach PDF guides</span>
            {docs.length === 0 ? (
              <p className="text-xs text-charcoal/50">
                No PDFs yet.{" "}
                <Link href="/inquiry-settings?tab=inquiry" className="text-gold hover:underline">
                  Upload some in Settings
                </Link>{" "}
                (great for bridal preview and wedding week info).
              </p>
            ) : (
              <>
                <div className="flex flex-wrap gap-x-5 gap-y-1.5">
                  {docs.map((d) => (
                    <label key={d.id} className="flex items-center gap-2">
                      <input
                        type="checkbox"
                        checked={pickedDocs.includes(d.id)}
                        onChange={(e) =>
                          setPickedDocs((p) => (e.target.checked ? [...p, d.id] : p.filter((x) => x !== d.id)))
                        }
                      />
                      {d.name}
                    </label>
                  ))}
                </div>
                <p className="text-xs text-charcoal/50 mt-1">Added to the email as download links.</p>
              </>
            )}
          </div>
          <div className="flex items-center gap-3">
            <button
              onClick={send}
              disabled={sending || !selected}
              className="bg-charcoal text-ivory rounded-md px-5 py-2 text-sm disabled:opacity-50 hover:bg-charcoal/90"
            >
              {sending ? "Sending..." : "Send"}
            </button>
            {status && (
              <span className={`text-sm ${status.kind === "ok" ? "text-gold" : "text-red-700"}`}>{status.text}</span>
            )}
          </div>
        </section>
      )}

      {tab === "sent" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-6">
          {sent.length === 0 ? (
            <p className="text-sm text-charcoal/60">Nothing sent yet. Emails, quotes and invoices you send will show up here.</p>
          ) : (
            <div className="divide-y divide-charcoal/10 text-sm">
              {sent.map((s) => (
                <div key={s.id} className="flex items-center justify-between gap-3 py-3">
                  <div className="min-w-0">
                    <p className="truncate">{s.subject || s.template_name}</p>
                    <p className="text-xs text-charcoal/50">
                      {s.bookings?.clients?.bride_name ?? "Client"}
                      {s.template_name ? ` · ${s.template_name}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-4 shrink-0">
                    <span className="text-charcoal/50 text-xs">{format(new Date(s.sent_at), "MMM d, h:mm a")}</span>
                    {s.booking_id && (
                      <Link href={`/bookings/${s.booking_id}`} className="text-gold text-xs hover:underline">
                        Booking
                      </Link>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function EmailsPage() {
  return (
    <AuthGuard>
      <Suspense fallback={<p className="text-charcoal/60">Loading...</p>}>
        <EmailsContent />
      </Suspense>
    </AuthGuard>
  );
}
