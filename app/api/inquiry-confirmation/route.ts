import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { brandedEmail, emailButton, emailParagraph, emailSectionTitle } from "@/lib/emailHtml";

/**
 * Called by the public inquiry form right after a bride submits. Sends her one
 * confirmation email with the studio's "show on inquiry form" PDFs. It only
 * sends when: the client row exists and is brand new, has an email, hasn't
 * already been emailed, and the studio actually has PDFs to share. So it can't
 * be used to email arbitrary addresses or send repeats.
 */
export async function POST(req: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const resendKey = process.env.RESEND_API_KEY;
  if (!url || !serviceKey || !resendKey) return NextResponse.json({ skipped: "not configured" });

  let body: { clientId?: string; stylistId?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  const { clientId, stylistId } = body;
  if (!clientId || !stylistId) return NextResponse.json({ error: "Missing ids." }, { status: 400 });

  const admin = createClient(url, serviceKey);
  const { data: client } = await admin
    .from("clients")
    .select("id, bride_name, email, created_at, inquiry_confirmation_sent_at")
    .eq("id", clientId)
    .eq("stylist_id", stylistId)
    .maybeSingle();
  if (!client?.email || client.inquiry_confirmation_sent_at) return NextResponse.json({ skipped: "nothing to send" });
  if (Date.now() - new Date(client.created_at).getTime() > 15 * 60 * 1000) {
    return NextResponse.json({ skipped: "too old" });
  }

  const { data: docs } = await admin
    .from("studio_documents")
    .select("name, file_path")
    .eq("studio_id", stylistId)
    .eq("show_on_inquiry", true)
    .order("created_at");
  if (!docs || docs.length === 0) return NextResponse.json({ skipped: "no documents" });

  // Claim the send first so a double-submit can't email twice.
  const { data: claimed } = await admin
    .from("clients")
    .update({ inquiry_confirmation_sent_at: new Date().toISOString() })
    .eq("id", clientId)
    .is("inquiry_confirmation_sent_at", null)
    .select("id");
  if (!claimed || claimed.length === 0) return NextResponse.json({ skipped: "already sent" });

  const { data: settings } = await admin
    .from("studio_settings")
    .select("studio_name, contact_email")
    .eq("studio_id", stylistId)
    .maybeSingle();
  const studioName = settings?.studio_name || "Your stylist";
  const firstName = (client.bride_name || "").split(" ")[0] || "there";

  const links = docs.map((d) => ({
    name: d.name as string,
    href: admin.storage.from("studio-documents").getPublicUrl(d.file_path as string).data.publicUrl,
  }));

  const bodyHtml =
    emailParagraph(`Hi ${firstName},`) +
    emailParagraph(
      "Thank you so much for reaching out. We've received your inquiry and will be in touch soon. In the meantime, here are a few things we'd love for you to look over."
    ) +
    emailSectionTitle("Your guides") +
    links.map((l) => emailButton(l.name, l.href)).join("");
  const html = brandedEmail({ studioName, heading: "We got your inquiry", bodyHtml });
  const text = `Hi ${firstName},\n\nThank you so much for reaching out. We've received your inquiry and will be in touch soon. In the meantime, here are a few things we'd love for you to look over:\n\n${links
    .map((l) => `${l.name}: ${l.href}`)
    .join("\n")}\n\n${studioName}`;

  const fromAddress = process.env.RESEND_FROM_EMAIL || "notifications@vayled.com";
  const res = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${resendKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      from: `${studioName} <${fromAddress}>`,
      to: [client.email],
      reply_to: settings?.contact_email || undefined,
      subject: `Thank you for your inquiry, ${studioName}`,
      text,
      html,
    }),
  });
  if (!res.ok) {
    console.error("inquiry-confirmation resend error:", await res.text());
    // Release the claim so a retry is possible.
    await admin.from("clients").update({ inquiry_confirmation_sent_at: null }).eq("id", clientId);
    return NextResponse.json({ error: "send failed" }, { status: 502 });
  }
  return NextResponse.json({ ok: true });
}
