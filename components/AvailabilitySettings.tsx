"use client";

import { useEffect, useState } from "react";
import { format, parseISO } from "date-fns";
import { supabase } from "@/lib/supabaseClient";
import MultiDayPicker from "@/components/MultiDayPicker";
import { daysToRanges } from "@/lib/dayRanges";

type Block = { id: string; start_date: string; end_date: string; reason: string | null };

export default function AvailabilitySettings() {
  const [studioId, setStudioId] = useState<string | null>(null);
  const [on, setOn] = useState(false);
  const [note, setNote] = useState("");
  const [showStylists, setShowStylists] = useState(false);
  const [loading, setLoading] = useState(true);
  const [blocks, setBlocks] = useState<Block[]>([]);
  const [days, setDays] = useState<string[]>([]);
  const [reason, setReason] = useState("");
  const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  useEffect(() => {
    (async () => {
      const { data: u } = await supabase.auth.getUser();
      const uid = u.user?.id ?? null;
      setStudioId(uid);
      if (uid) {
        const { data } = await supabase
          .from("studio_settings")
          .select("availability_public, availability_note, availability_show_stylists")
          .eq("studio_id", uid)
          .maybeSingle();
        setOn(Boolean(data?.availability_public));
        setNote(data?.availability_note ?? "");
        setShowStylists(Boolean(data?.availability_show_stylists));
        const { data: b } = await supabase.from("studio_blocked_dates").select("*").order("start_date");
        setBlocks((b as Block[]) ?? []);
      }
      setLoading(false);
    })();
  }, []);

  const link = studioId && typeof window !== "undefined" ? `${window.location.origin}/availability/${studioId}` : "";

  async function save(nextOn = on, nextShow = showStylists) {
    if (!studioId) return;
    const patch = { availability_public: nextOn, availability_note: note.trim() || null, availability_show_stylists: nextShow };
    const { data: existing } = await supabase.from("studio_settings").select("studio_id").eq("studio_id", studioId).maybeSingle();
    const { data: saved, error } = existing
      ? await supabase.from("studio_settings").update(patch).eq("studio_id", studioId).select("availability_public")
      : await supabase.from("studio_settings").insert({ studio_id: studioId, ...patch }).select("availability_public");
    if (error || !saved || saved.length === 0) {
      setMsg({
        kind: "error",
        text: `Couldn't save${error ? `: ${error.message}` : " (nothing was updated)"}. Make sure the availability SQL has been run in Supabase.`,
      });
      return;
    }
    setMsg({
      kind: "ok",
      text: saved[0].availability_public ? "Saved. Your public page is ON." : "Saved. Your public page is OFF.",
    });
  }

  async function addBlocks() {
    if (!studioId || days.length === 0) return;
    const rows = daysToRanges(days).map((r) => ({ studio_id: studioId, start_date: r.start, end_date: r.end, reason: reason.trim() || null }));
    const { data, error } = await supabase.from("studio_blocked_dates").insert(rows).select();
    if (error) {
      setMsg({ kind: "error", text: "Couldn't save those dates. Make sure the availability SQL has been run in Supabase." });
      return;
    }
    setBlocks([...blocks, ...((data as Block[]) ?? [])].sort((a, b) => a.start_date.localeCompare(b.start_date)));
    setDays([]);
    setReason("");
    setMsg({ kind: "ok", text: "Dates blocked." });
  }

  async function removeBlock(id: string) {
    await supabase.from("studio_blocked_dates").delete().eq("id", id);
    setBlocks(blocks.filter((b) => b.id !== id));
  }

  async function copy() {
    await navigator.clipboard.writeText(link);
    setMsg({ kind: "ok", text: "Link copied." });
  }

  if (loading) return <p className="text-sm text-charcoal/60">Loading...</p>;

  return (
    <div className="space-y-6">
      <div>
        <h2 className="font-serif text-lg mb-1">Availability calendar</h2>
        <p className="text-sm text-charcoal/60">
          A public page anyone can open to see which wedding dates you still have open. Share the link on your website,
          Instagram, or in a reply. It shows only open and booked dates, never names or details. Booked weddings close their dates
          automatically (a date shows as booked once every stylist on your team has a wedding that day), and you can add
          your own time off below.
        </p>
      </div>

      <label className="flex items-center gap-3 text-sm">
        <input
          type="checkbox"
          checked={on}
          onChange={(e) => {
            setOn(e.target.checked);
            save(e.target.checked);
          }}
        />
        Turn on my public availability page
      </label>

      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          className="mt-1"
          checked={showStylists}
          onChange={(e) => {
            setShowStylists(e.target.checked);
            save(on, e.target.checked);
          }}
        />
        <span>
          Let brides choose a stylist
          <span className="block text-xs text-charcoal/50">
            Adds a dropdown with each active stylist&apos;s name. Her dates close when she has a booked wedding or her own
            time off (Stylists &gt; Time off), plus any dates you block below.
          </span>
        </span>
      </label>

      <label className="block text-sm">
        <span className="block text-charcoal/70 mb-1">Short note at the top (optional)</span>
        <textarea
          rows={2}
          value={note}
          onChange={(e) => setNote(e.target.value)}
          onBlur={() => save()}
          placeholder="Now booking 2027 weddings. Dates fill quickly!"
          className="w-full border border-charcoal/20 rounded-md px-3 py-2 text-sm focus:outline-none focus:border-charcoal/30"
        />
      </label>

      {on && (
        <div className="border border-charcoal/15 bg-ivory p-4 space-y-3">
          <p className="text-[11px] uppercase tracking-[0.2em] text-wine">Your link</p>
          <p className="text-sm break-all">{link}</p>
          <div className="flex gap-3">
            <button onClick={copy} className="bg-wine text-ivory px-5 py-2.5 text-xs uppercase tracking-[0.2em] hover:bg-wine/90">
              Copy link
            </button>
            <a href={link} target="_blank" rel="noreferrer" className="border border-charcoal/25 px-5 py-2.5 text-xs uppercase tracking-[0.2em] hover:bg-charcoal/5">
              Preview
            </a>
          </div>
        </div>
      )}
      <div className="space-y-3 border-t border-charcoal/10 pt-6">
        <h3 className="text-xs uppercase tracking-[0.2em] text-wine">Your time off</h3>
        <p className="text-sm text-charcoal/60">Traveling or taking a break? Pick the days and they show as booked on your public calendar.</p>
        <MultiDayPicker selected={days} onChange={setDays} />
        <div className="flex flex-wrap gap-3 items-end">
          <label className="flex-1 min-w-[180px] text-sm">
            <span className="block text-charcoal/60 mb-1">Reason (only you see this)</span>
            <input
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              placeholder="Vacation, travel..."
              className="w-full border border-charcoal/20 px-3 py-2.5 text-sm focus:outline-none focus:border-charcoal/40"
            />
          </label>
          <button
            onClick={addBlocks}
            disabled={days.length === 0}
            className="bg-wine text-ivory px-6 py-3 text-xs uppercase tracking-[0.2em] disabled:opacity-40 hover:bg-wine/90"
          >
            Block these days
          </button>
        </div>
        {blocks.length > 0 && (
          <ul className="divide-y divide-charcoal/10 border border-charcoal/15 text-sm">
            {blocks.map((b) => (
              <li key={b.id} className="flex items-center justify-between px-4 py-2.5">
                <span>
                  {b.start_date === b.end_date
                    ? format(parseISO(b.start_date), "MMM d, yyyy")
                    : `${format(parseISO(b.start_date), "MMM d")} to ${format(parseISO(b.end_date), "MMM d, yyyy")}`}
                  {b.reason && <span className="text-charcoal/50"> · {b.reason}</span>}
                </span>
                <button onClick={() => removeBlock(b.id)} className="text-charcoal/40 hover:text-red-600" aria-label="Remove">
                  ×
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {msg && <p className={`text-sm ${msg.kind === "ok" ? "text-green-700" : "text-red-700"}`}>{msg.text}</p>}
      <p className="text-xs text-charcoal/50">
        Nothing else to maintain. When you book a wedding, its date closes on this page by itself. Inquiries don&apos;t
        change it.
      </p>
    </div>
  );
}
