"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isBefore,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";
import { supabase } from "@/lib/supabaseClient";

const MAX_MONTHS_AHEAD = 18;

export default function PublicAvailabilityPage() {
  const { studioId } = useParams<{ studioId: string }>();
  const [month, setMonth] = useState(startOfMonth(new Date()));
  const [state, setState] = useState<"loading" | "ready" | "off">("loading");
  const [studioName, setStudioName] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const [allTaken, setAllTaken] = useState<string[]>([]);
  const [people, setPeople] = useState<{ id: string; name: string; taken: string[] }[]>([]);
  const [who, setWho] = useState("");
  const [reason, setReason] = useState("");
  const [picked, setPicked] = useState<string | null>(null);
  const today = startOfDay(new Date());
  const lastMonth = startOfMonth(addMonths(today, MAX_MONTHS_AHEAD));

  useEffect(() => {
    (async () => {
      const from = format(today, "yyyy-MM-dd");
      const to = format(endOfMonth(lastMonth), "yyyy-MM-dd");
      const { data, error } = await supabase.rpc("get_public_availability", { p_studio: studioId, p_from: from, p_to: to });
      if (error || !data || (data as { status?: string }).status !== "ok") {
        setReason(error ? "error" : ((data as { status?: string } | null)?.status ?? "none"));
        setState("off");
        return;
      }
      const d = data as { studio_name: string | null; note: string | null; taken: string[]; stylists?: { id: string; name: string; taken: string[] }[] };
      setStudioName(d.studio_name || "");
      setNote(d.note);
      setAllTaken(d.taken);
      setPeople(d.stylists ?? []);
      setState("ready");
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studioId]);

  const taken = useMemo(() => new Set(who ? people.find((p) => p.id === who)?.taken ?? [] : allTaken), [who, people, allTaken]);
  const whoName = who ? people.find((p) => p.id === who)?.name : null;

  const days = useMemo(
    () => eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) }),
    [month]
  );

  if (state === "loading") {
    return <main className="min-h-screen bg-ivory flex items-center justify-center text-charcoal/60">Loading...</main>;
  }
  if (state === "off") {
    return (
      <main className="min-h-screen bg-ivory flex items-center justify-center px-6 text-center text-charcoal/70">
        <div>
          <p>This availability calendar isn&apos;t available right now.</p>
          <p className="text-xs text-charcoal/40 mt-3">
            {reason === "off"
              ? "The stylist hasn't turned on her public page yet."
              : reason === "no_settings"
              ? "No studio was found for this link."
              : reason === "error"
              ? "The calendar service isn't set up yet (database update needed)."
              : ""}
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-beige/40 text-charcoal sm:py-8">
      <div className="max-w-xl mx-auto bg-white shadow-[0_2px_24px_rgba(0,0,0,0.12)]">
        <div className="bg-wine text-center px-6 py-10">
          <p className="font-script text-4xl text-[#F3E9DF] leading-none">{studioName || "Availability"}</p>
          <p className="text-[10px] uppercase tracking-[0.35em] text-gold mt-3">Bridal Hair &amp; Makeup</p>
          <p className="inline-block mt-5 border border-gold text-gold px-5 py-1.5 text-[11px] uppercase tracking-[0.3em]">
            Wedding date availability
          </p>
        </div>

        <div className="px-5 sm:px-10 py-8">
          {note && <p className="text-sm text-charcoal/70 text-center mb-6 whitespace-pre-line">{note}</p>}

          {people.length > 0 && (
            <label className="block mb-6 text-sm">
              <span className="block text-[10px] uppercase tracking-[0.25em] text-charcoal/50 mb-1.5">Show availability for</span>
              <select
                value={who}
                onChange={(e) => {
                  setWho(e.target.value);
                  setPicked(null);
                }}
                className="w-full border border-charcoal/25 px-3 py-2.5 bg-white focus:outline-none focus:border-wine"
              >
                <option value="">Anyone on the team</option>
                {people.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <div className="flex items-center justify-between mb-4">
            <button
              onClick={() => setMonth(subMonths(month, 1))}
              disabled={!isBefore(startOfMonth(today), month)}
              className="px-3 py-1.5 text-xl text-wine disabled:opacity-20"
              aria-label="Previous month"
            >
              ‹
            </button>
            <p className="text-sm uppercase tracking-[0.25em] text-wine">{format(month, "MMMM yyyy")}</p>
            <button
              onClick={() => setMonth(addMonths(month, 1))}
              disabled={!isBefore(month, lastMonth)}
              className="px-3 py-1.5 text-xl text-wine disabled:opacity-20"
              aria-label="Next month"
            >
              ›
            </button>
          </div>

          <div className="grid grid-cols-7 text-center text-[10px] uppercase tracking-[0.15em] text-charcoal/50 mb-1">
            {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => (
              <div key={d} className="py-2">
                {d}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {days.map((day) => {
              const key = format(day, "yyyy-MM-dd");
              const inMonth = isSameMonth(day, month);
              const past = isBefore(day, today);
              const isTaken = taken.has(key);
              const open = inMonth && !past && !isTaken;
              const selected = picked === key;
              return (
                <button
                  key={key}
                  disabled={!open}
                  onClick={() => setPicked(selected ? null : key)}
                  className={`aspect-square text-sm flex items-center justify-center border transition-colors ${
                    !inMonth
                      ? "border-transparent text-transparent"
                      : past
                      ? "border-transparent text-charcoal/20"
                      : isTaken
                      ? "border-transparent bg-charcoal/5 text-charcoal/30 line-through"
                      : selected
                      ? "bg-wine text-ivory border-wine"
                      : "border-gold/60 text-wine hover:bg-wine hover:text-ivory"
                  }`}
                >
                  {format(day, "d")}
                </button>
              );
            })}
          </div>

          <div className="flex justify-center gap-6 text-xs text-charcoal/60 mt-5">
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 border border-gold/60 inline-block" /> Available
            </span>
            <span className="flex items-center gap-2">
              <span className="w-3.5 h-3.5 bg-charcoal/10 inline-block" /> Booked
            </span>
          </div>

          <div className="mt-8 text-center">
            {picked ? (
              <>
                <p className="font-serif text-lg mb-3">{format(new Date(picked + "T12:00:00"), "EEEE, MMMM d, yyyy")} is open{whoName ? ` with ${whoName}` : ""}.</p>
                <Link
                  href={`/inquire/${studioId}?date=${picked}`}
                  className="inline-block bg-wine text-ivory px-7 py-3 text-xs uppercase tracking-[0.2em] hover:bg-wine/90"
                >
                  Inquire about this date
                </Link>
              </>
            ) : (
              <p className="text-sm text-charcoal/50">Tap an open date to inquire.</p>
            )}
          </div>
        </div>
        <div className="bg-beige text-center py-4 text-[10px] uppercase tracking-[0.3em] text-charcoal/50">Sent with Vayled</div>
      </div>
    </main>
  );
}
