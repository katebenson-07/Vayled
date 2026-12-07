import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { brandedEmail, emailButton, emailParagraph } from "@/lib/emailHtml";
import { DEFAULT_QUESTIONNAIRE } from "@/lib/defaultQuestionnaire";
import { buildReminder, DEFAULT_FEEDBACK_TEMPLATE, DEFAULT_REMINDER_TEMPLATE, fillTemplate, sendViaTwilio, toE164 } from "@/lib/sms";

/**
 * Daily job (see vercel.json). Texts every bride whose appointment is tomorrow
 * in her stylist's time zone. Uses the service-role key because it has to look
 * across all studios; protected by CRON_SECRET, which Vercel sends as a Bearer
 * token on cron calls.
 */
export const dynamic = "force-dynamic";

function yesterdayIn(tz: string): string {
  const d = new Date(Date.now() - 24 * 60 * 60 * 1000);
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
}

function tomorrowIn(tz: string): string {
  const d = new Date(Date.now() + 24 * 60 * 60 * 1000);
  // en-CA formats as yyyy-mm-dd
  return new Intl.DateTimeFormat("en-CA", { timeZone: tz }).format(d);
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!serviceKey) return NextResponse.json({ error: "Missing service key." }, { status: 501 });

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, serviceKey);

  // Only studios that have texts on. (Studios with no row use the defaults, so include them via a second pass.)
  const { data: settingsRows } = await db.from("sms_settings").select("*");
  const settingsByStudio = new Map((settingsRows ?? []).map((s) => [s.studio_id as string, s]));

  // Window wide enough to cover every US time zone; each row is rechecked below.
  const from = new Date(Date.now()).toISOString().slice(0, 10);
  const to = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data: appts } = await db
    .from("appointments")
    .select("*")
    .gte("appointment_date", from)
    .lte("appointment_date", to)
    .in("status", ["confirmed", "pending"])
    .is("reminder_sent_at", null)
    .not("client_id", "is", null);

  let sent = 0;
  let failed = 0;
  for (const a of appts ?? []) {
    const s = settingsByStudio.get(a.studio_id);
    if (s && s.reminder_enabled === false) continue;
    const tz = s?.timezone ?? "America/Chicago";
    if (a.appointment_date !== tomorrowIn(tz)) continue;

    const [{ data: client }, { data: studio }] = await Promise.all([
      db.from("clients").select("bride_name, phone, sms_consent").eq("id", a.client_id).maybeSingle(),
      db.from("studio_settings").select("studio_name, contact_phone").eq("studio_id", a.studio_id).maybeSingle(),
    ]);
    if (client?.sms_consent === false) continue;
    const phone = toE164(client?.phone);
    if (!client || !phone) continue;

    const body = buildReminder(s?.reminder_template ?? DEFAULT_REMINDER_TEMPLATE, s?.reminder_extra ?? "", {
      bride_name: client.bride_name,
      title: a.title,
      date: a.appointment_date,
      time: a.appointment_time,
      location: a.location,
      studio_name: studio?.studio_name ?? null,
      studio_phone: studio?.contact_phone ?? null,
    });
    const err = await sendViaTwilio(phone, body);
    // Texting isn't set up yet: skip texts but still run the email jobs below.
    if (err === "not_configured") break;
    if (err) {
      failed++;
      continue;
    }
    await db.from("appointments").update({ reminder_sent_at: new Date().toISOString() }).eq("id", a.id);
    sent++;
  }

  // Feedback form: text the bride the morning after her preview.
  let feedbackSent = 0;
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://www.vayled.com";
  const back = new Date(Date.now() - 3 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const { data: previews } = await db
    .from("trial_sessions")
    .select("id, studio_id, booking_id, session_date")
    .gte("session_date", back)
    .lte("session_date", from)
    .is("feedback_sent_at", null)
    .is("feedback_submitted_at", null);
  for (const t of previews ?? []) {
    const s = settingsByStudio.get(t.studio_id);
    if (s && s.feedback_enabled === false) continue;
    const tz = s?.timezone ?? "America/Chicago";
    if (t.session_date !== yesterdayIn(tz)) continue;

    const { data: booking } = await db.from("bookings").select("client_id, status").eq("id", t.booking_id).maybeSingle();
    if (!booking || booking.status === "cancelled") continue;
    const [{ data: client }, { data: studio }] = await Promise.all([
      db.from("clients").select("bride_name, phone, sms_consent").eq("id", booking.client_id).maybeSingle(),
      db.from("studio_settings").select("studio_name, contact_phone").eq("studio_id", t.studio_id).maybeSingle(),
    ]);
    if (!client || client.sms_consent === false) continue;
    const phone = toE164(client.phone);
    if (!phone) continue;

    const body = fillTemplate(s?.feedback_template ?? DEFAULT_FEEDBACK_TEMPLATE, {
      bride_name: client.bride_name,
      title: "Preview",
      date: t.session_date,
      time: null,
      location: null,
      studio_name: studio?.studio_name ?? null,
      studio_phone: studio?.contact_phone ?? null,
      feedback_link: `${site}/feedback/${t.booking_id}`,
    });
    const err = await sendViaTwilio(phone, body);
    if (err) {
      failed++;
      continue;
    }
    await db.from("trial_sessions").update({ feedback_sent_at: new Date().toISOString() }).eq("id", t.id);
    feedbackSent++;
  }

  // Preview questionnaire: email the bride the studio's default questionnaire
  // one week before her preview (one time per booking). A preview booked less
  // than a week out gets it on the next run.
  let questionnairesSent = 0;
  const weekOut = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);
  const resendKey = process.env.RESEND_API_KEY;
  if (resendKey) {
    const { data: upcoming } = await db
      .from("trial_sessions")
      .select("id, studio_id, booking_id, session_date, completed")
      .gte("session_date", from)
      .lte("session_date", weekOut)
      .or("completed.is.null,completed.eq.false");
    for (const t of upcoming ?? []) {
      const { data: already } = await db
        .from("questionnaire_responses")
        .select("id")
        .eq("booking_id", t.booking_id)
        .limit(1);
      if (already && already.length > 0) continue;

      const { data: booking } = await db.from("bookings").select("client_id, status").eq("id", t.booking_id).maybeSingle();
      if (!booking || booking.status === "cancelled" || booking.status === "ghosted") continue;
      const [{ data: client }, { data: studio }, { data: qs }] = await Promise.all([
        db.from("clients").select("bride_name, email").eq("id", booking.client_id).maybeSingle(),
        db.from("studio_settings").select("studio_name, contact_email").eq("studio_id", t.studio_id).maybeSingle(),
        db.from("questionnaires").select("*").eq("studio_id", t.studio_id).order("is_default", { ascending: false }).order("created_at").limit(1),
      ]);
      if (!client?.email) continue;
      const q = qs?.[0] ?? { id: null, ...DEFAULT_QUESTIONNAIRE };

      const link = `${site}/questionnaire/${t.booking_id}`;
      const studioName = studio?.studio_name || "Your stylist";
      const first = (client.bride_name || "there").split(" ")[0];
      const subject = "A few quick questions before your preview";
      const text = `Hi ${first}!\n\nYour preview is coming up and I would love to get to know what you have in mind. This takes about 5 minutes:\n\n${link}\n\nThank you!\n${studioName}`;
      const html = brandedEmail({
        studioName,
        heading: "Before your preview",
        bodyHtml:
          emailParagraph(`Hi ${first}!`) +
          emailParagraph(
            "Your preview is coming up and I would love to get to know what you have in mind for your wedding day look. These questions take about 5 minutes."
          ) +
          emailButton("Answer my questions", link) +
          emailParagraph(`Thank you!\n${studioName}`),
      });

      const fromAddress = process.env.RESEND_FROM_EMAIL || "notifications@vayled.com";
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          from: `${studioName} <${fromAddress}>`,
          to: [client.email],
          reply_to: studio?.contact_email || undefined,
          subject,
          text,
          html,
        }),
      });
      if (!res.ok) {
        failed++;
        continue;
      }
      await db.from("questionnaire_responses").insert({
        studio_id: t.studio_id,
        booking_id: t.booking_id,
        questionnaire_id: q.id,
        name: q.name,
        intro: q.intro,
        questions: q.questions,
      });
      await db.from("sent_emails").insert({
        studio_id: t.studio_id,
        booking_id: t.booking_id,
        template_name: "Preview prep questionnaire",
        subject,
      });
      questionnairesSent++;
    }
  }

  return NextResponse.json({ sent, feedbackSent, questionnairesSent, failed });
}
