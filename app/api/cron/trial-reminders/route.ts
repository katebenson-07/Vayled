import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { brandedEmail, emailButton, emailParagraph } from "@/lib/emailHtml";

/**
 * Daily job (see vercel.json). Emails each studio once, about a week before
 * their free trial ends, so the first charge is never a surprise. Protected by
 * CRON_SECRET, which Vercel sends as a Bearer token on cron calls.
 */
export const dynamic = "force-dynamic";

const DAYS_BEFORE = 7;

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 });
  }
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  if (!url || !serviceKey || !resendKey) return NextResponse.json({ error: "Not configured." }, { status: 501 });

  const db = createClient(url, serviceKey);
  const now = new Date();
  const soon = new Date(now.getTime() + DAYS_BEFORE * 24 * 60 * 60 * 1000);

  const { data: subs, error } = await db
    .from("studio_subscriptions")
    .select("studio_id, billing_interval, trial_end, cancel_at_period_end")
    .eq("status", "trialing")
    .eq("cancel_at_period_end", false)
    .is("trial_reminder_sent_at", null)
    .gt("trial_end", now.toISOString())
    .lte("trial_end", soon.toISOString());
  if (error) {
    console.error("trial-reminders query:", error.message);
    return NextResponse.json({ error: "Query failed." }, { status: 500 });
  }

  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://www.vayled.com";
  const fromAddress = process.env.RESEND_FROM_EMAIL || "notifications@vayled.com";
  let sent = 0;

  for (const s of subs ?? []) {
    // Claim first so an overlapping run can't email twice.
    const { data: claimed } = await db
      .from("studio_subscriptions")
      .update({ trial_reminder_sent_at: new Date().toISOString() })
      .eq("studio_id", s.studio_id)
      .is("trial_reminder_sent_at", null)
      .select("studio_id");
    if (!claimed || claimed.length === 0) continue;

    const { data: userRes } = await db.auth.admin.getUserById(s.studio_id as string);
    const user = userRes?.user;
    if (!user?.email) continue;

    const first = (user.user_metadata as { first_name?: string } | undefined)?.first_name?.trim() || "there";
    const endDate = new Date(s.trial_end as string).toLocaleDateString("en-US", {
      month: "long",
      day: "numeric",
      year: "numeric",
      timeZone: "America/New_York",
    });
    const price = s.billing_interval === "year" ? "$490 for the year" : "$49 a month";

    const bodyHtml =
      emailParagraph(`Hi ${first},`) +
      emailParagraph(
        `Just want to flag that your free trial of Vayled ends on ${endDate}. After that, the card you added will be charged ${price} so you can keep going without any interruption.`
      ) +
      emailParagraph(
        "If you'd like to change your plan, update your card, or cancel before then, you can do it anytime in Settings under Billing. No hard feelings either way."
      ) +
      emailButton("Manage billing", `${site}/inquiry-settings?tab=billing`) +
      emailParagraph("Thank you so much for being one of the first. If you have any thoughts or questions, just reply here.") +
      emailParagraph("Best,\nKate");
    const html = brandedEmail({ studioName: "Vayled", heading: "Your free trial is ending soon", bodyHtml });
    const text = `Hi ${first},\n\nJust want to flag that your free trial of Vayled ends on ${endDate}. After that, the card you added will be charged ${price} so you can keep going without any interruption.\n\nIf you'd like to change your plan, update your card, or cancel before then, you can do it anytime in Settings under Billing: ${site}/inquiry-settings?tab=billing\n\nThank you so much for being one of the first. If you have any thoughts or questions, just reply here.\n\nBest,\nKate`;

    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        from: `Vayled <${fromAddress}>`,
        to: [user.email],
        subject: `Your Vayled free trial ends ${endDate}`,
        text,
        html,
      }),
    });
    if (res.ok) {
      sent++;
    } else {
      console.error("trial-reminders resend error:", await res.text());
      // Release the claim so tomorrow's run retries.
      await db.from("studio_subscriptions").update({ trial_reminder_sent_at: null }).eq("studio_id", s.studio_id);
    }
  }

  return NextResponse.json({ checked: subs?.length ?? 0, sent });
}
