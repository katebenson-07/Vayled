import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

/**
 * Invite-code signup. Accounts are created here on the server (service role),
 * so Supabase's public "Allow new users to sign up" can stay OFF and nobody can
 * bypass the code by calling Supabase directly.
 */
export async function POST(req: NextRequest) {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!serviceKey || !url) return NextResponse.json({ error: "Signup isn't available yet." }, { status: 501 });

  let body: { code?: string; email?: string; password?: string; firstName?: string; lastName?: string; website?: string };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid request." }, { status: 400 });
  }
  // Honeypot: real people leave this empty.
  if (body.website) return NextResponse.json({ ok: true });

  const code = body.code?.trim() ?? "";
  const email = body.email?.trim().toLowerCase() ?? "";
  const password = body.password ?? "";
  const firstName = body.firstName?.trim().slice(0, 60) ?? "";
  const lastName = body.lastName?.trim().slice(0, 60) ?? "";
  if (!code) return NextResponse.json({ error: "Enter your invite code." }, { status: 400 });
  if (!firstName) return NextResponse.json({ error: "Enter your first name." }, { status: 400 });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: "Enter a valid email." }, { status: 400 });
  }
  if (password.length < 8) {
    return NextResponse.json({ error: "Password must be at least 8 characters." }, { status: 400 });
  }

  const admin = createClient(url, serviceKey);
  const { data: ok, error: codeErr } = await admin.rpc("consume_invite_code", { p_code: code });
  if (codeErr) {
    console.error("signup consume_invite_code:", codeErr.message);
    return NextResponse.json({ error: "Signup isn't available yet." }, { status: 500 });
  }
  if (!ok) return NextResponse.json({ error: "That invite code isn't valid or has been used up." }, { status: 400 });

  const { error } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: {
      first_name: firstName,
      last_name: lastName || undefined,
      full_name: [firstName, lastName].filter(Boolean).join(" "),
    },
  });
  if (error) {
    await admin.rpc("release_invite_code", { p_code: code });
    const exists = /already|registered|exists/i.test(error.message);
    return NextResponse.json(
      { error: exists ? "An account with that email already exists. Try signing in." : error.message },
      { status: exists ? 409 : 400 }
    );
  }
  return NextResponse.json({ ok: true });
}
