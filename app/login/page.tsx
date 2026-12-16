"use client";

import { Suspense, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import WaitlistForm from "@/components/WaitlistForm";
import WaitlistModal from "@/components/WaitlistModal";

function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const [mode, setMode] = useState<"signin" | "signup" | "waitlist">(
    searchParams.get("mode") === "signup" ? "signup" : "signin"
  );
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [code, setCode] = useState(searchParams.get("code") ?? "");
  const [website, setWebsite] = useState(""); // honeypot
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  async function handleSignup(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/signup", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, email, password, firstName, lastName, website }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error ?? "Couldn't create your account.");
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.replace("/dashboard");
    } catch (err: any) {
      setError(err.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      if (error) throw error;
      router.replace("/dashboard");
    } catch (err: any) {
      setError(err.message ?? "Something went wrong");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="min-h-screen bg-charcoal flex items-center justify-center p-6">
      {mode === "signin" && <WaitlistModal source="login-popup" />}
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <p className="font-logo text-3xl tracking-widest-lg uppercase text-ivory mb-2">Vayled</p>
          <p className="text-xs uppercase tracking-widest-lg text-beige/70">For bridal hair &amp; makeup studios</p>
        </div>
        <div className="w-full bg-ivory rounded-xl p-8">
          {mode === "signin" ? (
            <>
              <p className="text-sm text-charcoal/60 mb-6">Sign in to your studio</p>
              <form onSubmit={handleSubmit} className="space-y-4">
                <div>
                  <label className="block text-sm mb-1">Email</label>
                  <input
                    type="email"
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm mb-1">Password</label>
                  <input
                    type="password"
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={6}
                  />
                </div>
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-charcoal text-ivory rounded-md py-2 hover:bg-charcoal/90 disabled:opacity-50 uppercase text-xs tracking-widest-lg"
                >
                  {loading ? "Please wait..." : "Sign in"}
                </button>
              </form>
              <div className="flex items-center justify-between mt-4">
                <button
                  className="text-sm text-charcoal/60 hover:text-charcoal"
                  onClick={() => setMode("signup")}
                >
                  Have an invite code? Create account
                </button>
                <Link href="/forgot-password" className="text-sm text-charcoal/60 hover:text-charcoal">
                  Forgot password?
                </Link>
              </div>
            </>
          ) : mode === "signup" ? (
            <>
              <p className="text-sm text-charcoal/60 mb-1">Create your studio account</p>
              <p className="text-sm text-charcoal/60 mb-6">
                Vayled is in private beta. Enter the invite code you were given.
              </p>
              <form onSubmit={handleSignup} className="space-y-4">
                <div>
                  <label className="block text-sm mb-1">Invite code</label>
                  <input
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30 uppercase"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    required
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-sm mb-1">First name</label>
                    <input
                      className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      autoComplete="given-name"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-sm mb-1">Last name</label>
                    <input
                      className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      autoComplete="family-name"
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-sm mb-1">Email</label>
                  <input
                    type="email"
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                  />
                </div>
                <div>
                  <label className="block text-sm mb-1">Password</label>
                  <input
                    type="password"
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    minLength={8}
                  />
                </div>
                {/* honeypot */}
                <input
                  tabIndex={-1}
                  autoComplete="off"
                  className="hidden"
                  value={website}
                  onChange={(e) => setWebsite(e.target.value)}
                  aria-hidden="true"
                />
                {error && <p className="text-sm text-red-600">{error}</p>}
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full bg-charcoal text-ivory rounded-md py-2 hover:bg-charcoal/90 disabled:opacity-50 uppercase text-xs tracking-widest-lg"
                >
                  {loading ? "Please wait..." : "Create account"}
                </button>
              </form>
              <div className="flex items-center justify-between mt-4">
                <button className="text-sm text-charcoal/60 hover:text-charcoal" onClick={() => setMode("signin")}>
                  Already have an account? Sign in
                </button>
                <button className="text-sm text-charcoal/60 hover:text-charcoal" onClick={() => setMode("waitlist")}>
                  No code? Join the waitlist
                </button>
              </div>
            </>
          ) : (
            <>
              <p className="text-sm text-charcoal/60 mb-1">We&apos;re in private beta</p>
              <p className="text-sm text-charcoal/60 mb-6">
                We&apos;re onboarding studios in small batches right now. Join the waitlist and
                we&apos;ll email you when it&apos;s your turn — or when we officially launch.
              </p>
              <WaitlistForm source="login-page" dark={false} />
              <div className="mt-6">
                <button
                  className="text-sm text-charcoal/60 hover:text-charcoal"
                  onClick={() => setMode("signin")}
                >
                  Already have an account? Sign in
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<div className="min-h-screen bg-charcoal" />}>
      <LoginForm />
    </Suspense>
  );
}
