"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { sendEmail, openMailto } from "@/lib/sendEmail";
import { brandedEmail, emailButton, emailParagraph } from "@/lib/emailHtml";

type ReviewRow = {
  id: string;
  token: string;
  status: "requested" | "submitted";
  requested_at: string;
  rating: number | null;
  review_text: string | null;
  show_on_site: boolean;
};

/** Booking page: ask the bride for a review after the wedding, and see where it stands. */
export default function ReviewRequest({
  bookingId,
  brideName,
  brideEmail,
}: {
  bookingId: string;
  brideName: string;
  brideEmail: string | null;
}) {
  const [row, setRow] = useState<ReviewRow | null>(null);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function load() {
    const { data } = await supabase.from("client_reviews").select("*").eq("booking_id", bookingId).maybeSingle();
    setRow((data as ReviewRow) ?? null);
    setLoaded(true);
  }
  useEffect(() => {
    load();
  }, [bookingId]);

  async function request() {
    setMsg(null);
    if (!brideEmail) return setMsg({ kind: "error", text: "This bride has no email on file." });
    setBusy(true);
    const { data: u } = await supabase.auth.getUser();
    const uid = u.user?.id;
    if (!uid) return setBusy(false);

    let current = row;
    if (!current) {
      const { data, error } = await supabase
        .from("client_reviews")
        .insert({ studio_id: uid, booking_id: bookingId })
        .select("*")
        .single();
      if (error || !data) {
        setBusy(false);
        return setMsg({
          kind: "error",
          text: /client_reviews/.test(error?.message ?? "")
            ? "Reviews aren't set up yet. Run reviews-setup.sql in Supabase."
            : "Couldn't start the review request. Please try again.",
        });
      }
      current = data as ReviewRow;
      setRow(current);
    }

    const { data: ss } = await supabase.from("studio_settings").select("studio_name, contact_email").eq("studio_id", uid).maybeSingle();
    const studioName = ss?.studio_name || "Your stylist";
    const first = brideName.split(" ")[0] || "there";
    const link = `${window.location.origin}/review/${current.token}`;
    const subject = `How was your experience with ${studioName}?`;
    const body = `Hi ${first},\n\nCongratulations again! It was such an honor to be part of your day. If you have a minute, I would love to hear how it went. A few words and a star rating would mean so much to me.\n\n${link}\n\nThank you!\n${studioName}`;
    const html = brandedEmail({
      studioName,
      heading: "How was your experience?",
      bodyHtml:
        emailParagraph(`Hi ${first},`) +
        emailParagraph(
          "Congratulations again! It was such an honor to be part of your day. If you have a minute, I would love to hear how it went. A few words and a star rating would mean so much to me."
        ) +
        emailButton("Leave a review", link) +
        emailParagraph("Thank you!"),
    });

    const result = await sendEmail({
      to: brideEmail,
      subject,
      body,
      html,
      replyTo: ss?.contact_email,
      fromName: studioName,
      bookingId,
      templateName: "Review request",
    });
    setBusy(false);
    if (result.ok) setMsg({ kind: "ok", text: `Sent to ${brideEmail}` });
    else if (result.reason === "not_configured") {
      openMailto(brideEmail, subject, body);
      setMsg({ kind: "ok", text: "Opened your email app with the message filled in." });
    } else setMsg({ kind: "error", text: `Couldn't send: ${result.message ?? "unknown error"}` });
    load();
  }

  if (!loaded) return null;

  return (
    <div className="text-sm text-right space-y-1.5">
      {row?.status === "submitted" ? (
        <div>
          <p className="text-charcoal/70">
            <span className="text-charcoal">{"★".repeat(row.rating ?? 0)}</span>
            <span className="text-charcoal/20">{"★".repeat(5 - (row.rating ?? 0))}</span> review received
          </p>
          <Link href="/website" className="text-xs underline underline-offset-4 text-charcoal/60 hover:text-charcoal">
            {row.show_on_site ? "Showing on your website" : "Approve for your website"}
          </Link>
        </div>
      ) : (
        <>
          <button
            onClick={request}
            disabled={busy}
            className="border border-charcoal/25 rounded-md px-4 py-2 text-xs uppercase tracking-widest-lg hover:bg-charcoal/5 disabled:opacity-50"
          >
            {busy ? "Sending..." : row ? "Resend review request" : "Request review"}
          </button>
          {row && <p className="text-xs text-charcoal/50">Requested {new Date(row.requested_at).toLocaleDateString()}</p>}
        </>
      )}
      {msg && <p className={`text-xs ${msg.kind === "ok" ? "text-gold" : "text-red-700"}`}>{msg.text}</p>}
    </div>
  );
}
