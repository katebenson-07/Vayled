"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import { StylistWorkingHours } from "@/lib/types";

const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

type Row = { on: boolean; start: string; end: string };

/** Weekly hours for one stylist. Leave every day off to count all days as available. */
export default function WorkingHoursEditor({ stylistId, onSaved }: { stylistId: string; onSaved?: () => void }) {
  const [rows, setRows] = useState<Row[]>(DAYS.map(() => ({ on: false, start: "09:00", end: "17:00" })));
  const [loading, setLoading] = useState(true);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const { data } = await supabase.from("stylist_working_hours").select("*").eq("stylist_id", stylistId);
      const next: Row[] = DAYS.map(() => ({ on: false, start: "09:00", end: "17:00" }));
      for (const h of (data as StylistWorkingHours[]) ?? []) {
        next[h.day_of_week] = { on: true, start: h.start_time.slice(0, 5), end: h.end_time.slice(0, 5) };
      }
      setRows(next);
      setLoading(false);
    }
    load();
  }, [stylistId]);

  function patch(i: number, fields: Partial<Row>) {
    setRows((r) => r.map((x, idx) => (idx === i ? { ...x, ...fields } : x)));
  }

  async function save() {
    setError(null);
    const bad = rows.findIndex((r) => r.on && r.start >= r.end);
    if (bad >= 0) {
      setError(`${DAYS[bad]}: the end time has to be after the start time.`);
      return;
    }
    await supabase.from("stylist_working_hours").delete().eq("stylist_id", stylistId);
    const toInsert = rows
      .map((r, i) => ({ stylist_id: stylistId, day_of_week: i, start_time: r.start, end_time: r.end, on: r.on }))
      .filter((r) => r.on)
      .map(({ on: _on, ...rest }) => rest);
    if (toInsert.length > 0) {
      const { error: err } = await supabase.from("stylist_working_hours").insert(toInsert);
      if (err) {
        setError("Couldn't save. Make sure the availability setup SQL has been run.");
        return;
      }
    }
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
    onSaved?.();
  }

  if (loading) return <p className="text-charcoal/60 text-sm">Loading...</p>;

  return (
    <div className="text-sm">
      <div className="space-y-2 mb-3">
        {rows.map((r, i) => (
          <div key={i} className="flex items-center gap-3">
            <label className="flex items-center gap-2 w-32">
              <input type="checkbox" checked={r.on} onChange={(e) => patch(i, { on: e.target.checked })} />
              {DAYS[i]}
            </label>
            {r.on ? (
              <>
                <input
                  type="time"
                  className="border border-charcoal/20 rounded-md px-2 py-1 focus:outline-none focus:border-charcoal/30"
                  value={r.start}
                  onChange={(e) => patch(i, { start: e.target.value })}
                />
                <span className="text-charcoal/50">to</span>
                <input
                  type="time"
                  className="border border-charcoal/20 rounded-md px-2 py-1 focus:outline-none focus:border-charcoal/30"
                  value={r.end}
                  onChange={(e) => patch(i, { end: e.target.value })}
                />
              </>
            ) : (
              <span className="text-charcoal/40">Off</span>
            )}
          </div>
        ))}
      </div>
      <p className="text-xs text-charcoal/50 mb-3">
        Days left unchecked show as not working on the calendar. If no day is checked, every day counts as available.
      </p>
      <div className="flex items-center gap-3">
        <button onClick={save} className="bg-charcoal text-ivory rounded-md px-4 py-2 hover:bg-charcoal/90">
          Save hours
        </button>
        {saved && <span className="text-green-700">Saved.</span>}
        {error && <span className="text-red-600">{error}</span>}
      </div>
    </div>
  );
}
