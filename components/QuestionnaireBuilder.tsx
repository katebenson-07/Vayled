"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { Questionnaire, QuestionnaireQuestion } from "@/lib/types";
import { DEFAULT_QUESTIONNAIRE } from "@/lib/defaultQuestionnaire";

const TYPE_LABELS: Record<QuestionnaireQuestion["type"], string> = {
  short: "Short answer",
  long: "Long answer",
  choice: "Pick one",
  multi: "Pick several",
  yesno: "Yes / No",
};

/** Build, edit and choose the preview questionnaires (lives in Settings). */
export default function QuestionnaireBuilder() {
  const [items, setItems] = useState<Questionnaire[]>([]);
  const [loading, setLoading] = useState(true);
  const [openId, setOpenId] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      const { data: userData } = await supabase.auth.getUser();
      const studio_id = userData.user?.id;
      let { data } = await supabase.from("questionnaires").select("*").order("created_at");
      if ((!data || data.length === 0) && studio_id) {
        const { data: inserted } = await supabase
          .from("questionnaires")
          .insert({ ...DEFAULT_QUESTIONNAIRE, studio_id, is_default: true })
          .select();
        data = inserted ?? [];
      }
      setItems((data as Questionnaire[]) ?? []);
      setLoading(false);
    }
    load();
  }, []);

  function patch(id: string, fields: Partial<Questionnaire>) {
    setItems((list) => list.map((q) => (q.id === id ? { ...q, ...fields } : q)));
  }

  function patchQuestion(qid: string, idx: number, fields: Partial<QuestionnaireQuestion>) {
    setItems((list) =>
      list.map((q) =>
        q.id === qid ? { ...q, questions: q.questions.map((x, i) => (i === idx ? { ...x, ...fields } : x)) } : q
      )
    );
  }

  function addQuestion(qid: string) {
    setItems((list) =>
      list.map((q) =>
        q.id === qid
          ? { ...q, questions: [...q.questions, { id: crypto.randomUUID(), type: "short", label: "", required: false }] }
          : q
      )
    );
  }

  function removeQuestion(qid: string, idx: number) {
    setItems((list) => list.map((q) => (q.id === qid ? { ...q, questions: q.questions.filter((_, i) => i !== idx) } : q)));
  }

  function moveQuestion(qid: string, idx: number, dir: -1 | 1) {
    setItems((list) =>
      list.map((q) => {
        if (q.id !== qid) return q;
        const j = idx + dir;
        if (j < 0 || j >= q.questions.length) return q;
        const copy = [...q.questions];
        [copy[idx], copy[j]] = [copy[j], copy[idx]];
        return { ...q, questions: copy };
      })
    );
  }

  async function save(q: Questionnaire) {
    const clean = q.questions
      .filter((x) => x.label.trim())
      .map((x) => ({
        ...x,
        label: x.label.trim(),
        options:
          x.type === "choice" || x.type === "multi"
            ? (x.options ?? []).map((o) => o.trim()).filter(Boolean)
            : undefined,
      }));
    await supabase
      .from("questionnaires")
      .update({ name: q.name.trim() || "Untitled questionnaire", intro: q.intro, questions: clean })
      .eq("id", q.id);
    patch(q.id, { questions: clean });
    setSaved(q.id);
    setTimeout(() => setSaved(null), 2000);
  }

  async function makeDefault(q: Questionnaire) {
    // Only one is sent automatically.
    await supabase.from("questionnaires").update({ is_default: false }).neq("id", q.id);
    await supabase.from("questionnaires").update({ is_default: true }).eq("id", q.id);
    setItems((list) => list.map((x) => ({ ...x, is_default: x.id === q.id })));
  }

  async function addNew() {
    const { data: userData } = await supabase.auth.getUser();
    const { data } = await supabase
      .from("questionnaires")
      .insert({
        studio_id: userData.user?.id,
        name: "New questionnaire",
        intro: "",
        questions: [{ id: crypto.randomUUID(), type: "short", label: "", required: false }],
        is_default: false,
      })
      .select()
      .single();
    if (data) {
      setItems((list) => [...list, data as Questionnaire]);
      setOpenId((data as Questionnaire).id);
    }
  }

  async function remove(q: Questionnaire) {
    if (items.length <= 1) {
      alert("Keep at least one questionnaire.");
      return;
    }
    if (!window.confirm(`Delete "${q.name}"? Brides who already got it keep their copy.`)) return;
    await supabase.from("questionnaires").delete().eq("id", q.id);
    const rest = items.filter((x) => x.id !== q.id);
    if (q.is_default && rest[0]) {
      await supabase.from("questionnaires").update({ is_default: true }).eq("id", rest[0].id);
      rest[0] = { ...rest[0], is_default: true };
    }
    setItems(rest);
  }

  if (loading) return <p className="text-charcoal/60">Loading...</p>;

  return (
    <div>
      <div className="flex items-center justify-between mb-1">
        <h2 className="font-serif text-lg">Preview questionnaires</h2>
        <button onClick={addNew} className="bg-charcoal text-ivory rounded-md px-4 py-2 text-sm hover:bg-charcoal/90">
          New questionnaire
        </button>
      </div>
      <p className="text-charcoal/60 text-xs mb-4">
        The questionnaire marked &ldquo;Sent automatically&rdquo; goes to each bride by email one week before her preview. Her
        answers show on the preview page. You can also send a different one from there.
      </p>

      <div className="space-y-3">
        {items.map((q) => {
          const open = openId === q.id;
          return (
            <div key={q.id} className="border border-charcoal/10 rounded-lg">
              <div className="flex items-center justify-between gap-3 p-3">
                <button onClick={() => setOpenId(open ? null : q.id)} className="text-left min-w-0">
                  <p className="font-medium text-sm truncate">{q.name}</p>
                  <p className="text-xs text-charcoal/60">
                    {q.questions.length} question{q.questions.length === 1 ? "" : "s"}
                    {q.is_default ? " · Sent automatically" : ""}
                  </p>
                </button>
                <div className="flex items-center gap-3 text-sm shrink-0">
                  {!q.is_default && (
                    <button onClick={() => makeDefault(q)} className="text-gold">
                      Send automatically
                    </button>
                  )}
                  <button onClick={() => setOpenId(open ? null : q.id)} className="text-gold">
                    {open ? "Close" : "Edit"}
                  </button>
                </div>
              </div>

              {open && (
                <div className="border-t border-charcoal/10 p-4 space-y-4 text-sm">
                  <input
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 font-medium focus:outline-none focus:border-charcoal/30"
                    placeholder="Questionnaire name"
                    value={q.name}
                    onChange={(e) => patch(q.id, { name: e.target.value })}
                  />
                  <textarea
                    className="w-full border border-charcoal/20 rounded-md px-3 py-2 focus:outline-none focus:border-charcoal/30"
                    rows={2}
                    placeholder="A short note the bride sees at the top"
                    value={q.intro ?? ""}
                    onChange={(e) => patch(q.id, { intro: e.target.value })}
                  />

                  <div className="space-y-3">
                    {q.questions.map((x, i) => (
                      <div key={x.id} className="bg-ivory rounded-lg p-3 space-y-2">
                        <div className="flex items-center justify-between">
                          <span className="text-xs uppercase tracking-wide text-gold">Question {i + 1}</span>
                          <div className="flex items-center gap-1 text-xs">
                            <button
                              onClick={() => moveQuestion(q.id, i, -1)}
                              disabled={i === 0}
                              className="px-2 py-1 border border-charcoal/20 rounded disabled:opacity-50"
                            >
                              ↑
                            </button>
                            <button
                              onClick={() => moveQuestion(q.id, i, 1)}
                              disabled={i === q.questions.length - 1}
                              className="px-2 py-1 border border-charcoal/20 rounded disabled:opacity-50"
                            >
                              ↓
                            </button>
                            <button
                              onClick={() => removeQuestion(q.id, i)}
                              className="px-2 py-1 border border-red-200 text-red-600 rounded ml-1"
                            >
                              Remove
                            </button>
                          </div>
                        </div>
                        <input
                          className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                          placeholder="Your question"
                          value={x.label}
                          onChange={(e) => patchQuestion(q.id, i, { label: e.target.value })}
                        />
                        <div className="flex flex-wrap items-center gap-3">
                          <select
                            className="border border-charcoal/20 rounded-md px-2 py-1.5 bg-white"
                            value={x.type}
                            onChange={(e) =>
                              patchQuestion(q.id, i, { type: e.target.value as QuestionnaireQuestion["type"] })
                            }
                          >
                            {Object.entries(TYPE_LABELS).map(([k, v]) => (
                              <option key={k} value={k}>
                                {v}
                              </option>
                            ))}
                          </select>
                          <label className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={!!x.required}
                              onChange={(e) => patchQuestion(q.id, i, { required: e.target.checked })}
                            />
                            Required
                          </label>
                        </div>
                        {(x.type === "choice" || x.type === "multi") && (
                          <textarea
                            className="w-full border border-charcoal/20 rounded-md px-3 py-2 bg-white focus:outline-none focus:border-charcoal/30"
                            rows={3}
                            placeholder="One choice per line"
                            value={(x.options ?? []).join("\n")}
                            onChange={(e) => patchQuestion(q.id, i, { options: e.target.value.split("\n") })}
                          />
                        )}
                      </div>
                    ))}
                    <button
                      onClick={() => addQuestion(q.id)}
                      className="w-full border border-dashed border-charcoal/30 rounded-lg py-2 text-charcoal/60 hover:bg-ivory"
                    >
                      + Add question
                    </button>
                  </div>

                  <div className="flex items-center gap-2">
                    <button onClick={() => save(q)} className="bg-charcoal text-ivory rounded-md px-4 py-2 hover:bg-charcoal/90">
                      Save
                    </button>
                    <button onClick={() => remove(q)} className="border border-red-200 text-red-600 rounded-md px-4 py-2">
                      Delete
                    </button>
                    {saved === q.id && <span className="text-green-700">Saved.</span>}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
