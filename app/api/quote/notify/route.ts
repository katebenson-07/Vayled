import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { declineSummary } from "@/lib/declineReasons";

/**
 * Called by the public /quote/[token] page right after a bride accepts or
 * declines. Emails the stylist her answer (once). Public on purpose, but it
 * only acts on a real, already-answered quote and only emails that quote's
 * own studio, so it can't be used to send mail anywhere else.
 */
function esc(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

export async function POST(req: NextRequest) {
  let token: string | undefined;
  try {
    token = (await req.json()).token;
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!token || !uuidRe.test(token)) return NextResponse.json({ error: "Invalid token." }, { status: 400 });

  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  if (!serviceKey || !resendKey) {
    console.error("quote/notify skipped: missing", !serviceKey ? "SUPABASE_SERVICE_ROLE_KEY" : "RESEND_API_KEY");
    return NextResponse.json({ ok: false, skipped: "not_configured" });
  }

  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL as string, serviceKey);
  const { data: q } = await db.from("quotes").select("*").eq("token", token).maybeSingle();
  if (!q || (q.status !== "accepted" && q.status !== "declined") || q.notified_at) {
    console.warn("quote/notify skipped: nothing to send", { found: !!q, status: q?.status, notified: !!q?.notified_at });
    return NextResponse.json({ ok: true, skipped: "nothing_to_send" });
  }

  const { data: userRes } = await db.auth.admin.getUserById(q.studio_id);
  const studioEmail = userRes?.user?.email;
  if (!studioEmail) {
    console.error("quote/notify skipped: no studio email for", q.studio_id);
    return NextResponse.json({ ok: false, skipped: "no_studio_email" });
  }

  const snap = (q.snapshot ?? {}) as {
    bride_name?: string;
    bride_email?: string;
    wedding_date?: string;
    studio_name?: string;
  };
  const bride = snap.bride_name || "Your client";
  const site = process.env.NEXT_PUBLIC_SITE_URL || "https://www.vayled.com";
  const link = `${site}/bookings/${q.booking_id}`;
  const accepted = q.status === "accepted";

  const subject = accepted ? `${bride} accepted your quote and signed the contract` : `${bride} declined your quote`;
  const lines = accepted
    ? [
        `${bride} accepted your quote and signed the contract${q.signed_name ? ` as "${q.signed_name}"` : ""}.`,
        "Her contract is now marked signed in Vayled.",
      ]
    : [
        `${bride} declined your quote.`,
        declineSummary(q.decline_reason) ? `Why: ${declineSummary(q.decline_reason)}` : "She didn't say why.",
      ];
  const text = `${lines.join("\n\n")}\n\nOpen the booking: ${link}\n\n— Vayled`;
  const html = `<div style="font-family:Arial,sans-serif;color:#1C1B1B;max-width:520px">
<h2 style="font-weight:600">${esc(subject)}</h2>
${lines.map((l) => `<p>${esc(l)}</p>`).join("")}
<p><a href="${link}" style="background:#4D0E12;color:#fff;padding:10px 18px;text-decoration:none;border-radius:4px;display:inline-block">Open the booking</a></p>
<p style="color:#777;font-size:12px">Sent by Vayled</p></div>`;

  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `Vayled <${process.env.RESEND_FROM_EMAIL || "notifications@vayled.com"}>`,
      to: [studioEmail],
      reply_to: snap.bride_email || undefined,
      subject,
      text,
      html,
    }),
  });
  if (!res.ok) {
    console.error("quote/notify Resend error:", res.status, await res.text());
    return NextResponse.json({ ok: false, error: "Email failed." }, { status: 502 });
  }

  await db.from("quotes").update({ notified_at: new Date().toISOString() }).eq("id", q.id);
  return NextResponse.json({ ok: true });
}
