"use client";

import { useEffect, useState } from "react";
import { useParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import Logo from "@/components/Logo";
import { QuestionnaireQuestion } from "@/lib/types";

interface FormInfo {
  name: string;
  intro: string | null;
  questions: QuestionnaireQuestion[];
  submitted: boolean;
  bride_name: string;
  studio_name: string;
}

type Answers = Record<string, string | string[]>;

const INK = "text-[#3B1A1F]";
const MUTED = "text-[#3B1A1F]/65";
const LINE = "border-[#B9AE9C]";
const FIELD = "bg-[#EBEAE2]";

/** Public, no login: the bride answers the stylist's preview questionnaire. */
export default function QuestionnairePage() {
  const { bookingId } = useParams<{ bookingId: string }>();
  const [info, setInfo] = useState<FormInfo | null>(null);
  const [loading, setLoading] = useState(true);
  const [missing, setMissing] = useState(false);
  const [answers, setAnswers] = useState<Answers>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    (async () => {
      const { data, error: rpcError } = await supabase.rpc("get_questionnaire", { p_booking_id: bookingId });
      if (rpcError || !data) setMissing(true);
      else setInfo(data as FormInfo);
      setLoading(false);
    })();
  }, [bookingId]);

  function set(id: string, value: string | string[]) {
    setAnswers((a) => ({ ...a, [id]: value }));
  }

  function isFilled(q: QuestionnaireQuestion) {
    const v = answers[q.id];
    return Array.isArray(v) ? v.length > 0 : !!(v && v.trim());
  }

  const missingRequired = info ? info.questions.filter((q) => q.required && !isFilled(q)) : [];

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (missingRequired.length > 0) {
      setError("Please answer the questions marked with a star.");
      return;
    }
    setSubmitting(true);
    setError(null);
    const { data, error: rpcError } = await supabase.rpc("submit_questionnaire", {
      p_booking_id: bookingId,
      p_answers: answers,
    });
    setSubmitting(false);
    const result = data as { ok: boolean; error?: string } | null;
    if (rpcError || !result?.ok) {
      setError(result?.error ?? "Something went wrong. Please try again.");
      return;
    }
    setDone(true);
  }

  const shell = (body: React.ReactNode) => (
    <div className="min-h-screen bg-[#EAE9E1]">
      <header className="bg-[#38181D] text-[#F1EEE6]">
        <div className="max-w-2xl mx-auto px-6 pt-8 pb-14">
          <div className="flex items-start justify-between mb-10">
            <Logo size="md" />
            {info && <span className="text-[10px] uppercase tracking-[0.3em] opacity-80">{info.studio_name}</span>}
          </div>
          <p className="text-[11px] uppercase tracking-[0.3em] opacity-70 mb-3">Before your preview</p>
          <h1 className="font-script text-5xl md:text-6xl leading-none">{info?.name ?? "Questionnaire"}</h1>
        </div>
      </header>
      {body}
      <p className="text-center text-[10px] uppercase tracking-[0.3em] text-[#3B1A1F]/40 py-10">Powered by Vayled</p>
    </div>
  );

  if (loading) return <div className="min-h-screen bg-[#EAE9E1] flex items-center justify-center text-[#3B1A1F]/60">Loading...</div>;
  if (missing || !info)
    return (
      <div className="min-h-screen bg-[#EAE9E1] flex items-center justify-center px-6 text-center text-[#3B1A1F]/70">
        This link isn&apos;t working. Please reach out to your stylist.
      </div>
    );

  const first = info.bride_name.split(" ")[0];

  if (done || info.submitted)
    return shell(
      <div className="max-w-2xl mx-auto px-6 -mt-8 relative">
        <div className="bg-[#DDD9CA] border border-[#B9AE9C] p-10 text-center">
          <h2 className={`font-script text-4xl mb-3 ${INK}`}>Thank you{done ? "" : " again"}, {first}.</h2>
          <p className={`leading-relaxed ${MUTED}`}>
            {info.studio_name} has your answers and will use them to prepare for your preview.
          </p>
        </div>
      </div>
    );

  return shell(
    <form onSubmit={submit} className="max-w-2xl mx-auto px-4 md:px-6 -mt-8 relative">
      <div className={`bg-[#DDD9CA] border ${LINE} p-6 md:p-10 space-y-8`}>
        <p className={`leading-relaxed ${MUTED}`}>
          Hi {first}! {info.intro}
        </p>

        {info.questions.map((q) => (
          <div key={q.id}>
            <p className={`text-sm font-medium mb-3 ${INK}`}>
              {q.label}
              {q.required ? " *" : ""}
            </p>

            {q.type === "short" && (
              <input
                className={`w-full border ${LINE} ${FIELD} px-4 py-3 ${INK} focus:outline-none`}
                value={(answers[q.id] as string) ?? ""}
                maxLength={300}
                onChange={(e) => set(q.id, e.target.value)}
              />
            )}

            {q.type === "long" && (
              <textarea
                rows={4}
                maxLength={1500}
                className={`w-full border ${LINE} ${FIELD} px-4 py-3 ${INK} focus:outline-none resize-none`}
                value={(answers[q.id] as string) ?? ""}
                onChange={(e) => set(q.id, e.target.value)}
              />
            )}

            {(q.type === "choice" || q.type === "yesno") && (
              <div className="flex flex-wrap gap-2">
                {(q.type === "yesno" ? ["Yes", "No"] : q.options ?? []).map((o) => {
                  const on = answers[q.id] === o;
                  return (
                    <button
                      key={o}
                      type="button"
                      onClick={() => set(q.id, on ? "" : o)}
                      className={`px-4 py-2 text-sm border ${LINE} ${
                        on ? "bg-[#3B1A1F] text-[#EBEAE2]" : `${FIELD} ${INK}`
                      }`}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
            )}

            {q.type === "multi" && (
              <div className="flex flex-wrap gap-2">
                {(q.options ?? []).map((o) => {
                  const cur = (answers[q.id] as string[]) ?? [];
                  const on = cur.includes(o);
                  return (
                    <button
                      key={o}
                      type="button"
                      onClick={() => set(q.id, on ? cur.filter((x) => x !== o) : [...cur, o])}
                      className={`px-4 py-2 text-sm border ${LINE} ${
                        on ? "bg-[#3B1A1F] text-[#EBEAE2]" : `${FIELD} ${INK}`
                      }`}
                    >
                      {o}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        <div className={`border-t ${LINE} pt-6`}>
          {error && <p className="text-sm text-red-700 mb-4">{error}</p>}
          <button
            type="submit"
            disabled={submitting}
            className="w-full md:w-auto px-10 py-4 bg-[#3B1A1F] text-[#EBEAE2] text-[12px] uppercase tracking-[0.25em] disabled:opacity-40 hover:bg-[#4D0E12]"
          >
            {submitting ? "Sending" : "Send my answers"}
          </button>
        </div>
      </div>
    </form>
  );
}
