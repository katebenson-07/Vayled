"use client";

import { useState } from "react";
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameMonth,
  parseISO,
  startOfMonth,
  startOfWeek,
  subMonths,
} from "date-fns";

/**
 * Month calendar where you tap as many days as you like. Tap a day to add or
 * remove it. Hold Shift and tap a second day to select everything in between.
 * Days are yyyy-MM-dd strings.
 */
export default function MultiDayPicker({
  selected,
  onChange,
}: {
  selected: string[];
  onChange: (days: string[]) => void;
}) {
  const [month, setMonth] = useState(new Date());
  const [anchor, setAnchor] = useState<string | null>(null);

  const days = eachDayOfInterval({ start: startOfWeek(startOfMonth(month)), end: endOfWeek(endOfMonth(month)) });
  const chosen = new Set(selected);

  function click(key: string, shift: boolean) {
    if (shift && anchor) {
      const [a, b] = anchor < key ? [anchor, key] : [key, anchor];
      const range = eachDayOfInterval({ start: parseISO(a), end: parseISO(b) }).map((d) => format(d, "yyyy-MM-dd"));
      onChange(Array.from(new Set([...selected, ...range])));
    } else {
      onChange(chosen.has(key) ? selected.filter((k) => k !== key) : [...selected, key]);
    }
    setAnchor(key);
  }

  return (
    <div className="inline-block border border-charcoal/10 rounded-lg p-3 bg-white">
      <div className="flex items-center justify-between mb-2">
        <button type="button" onClick={() => setMonth(subMonths(month, 1))} className="px-2 py-1 border border-charcoal/20 rounded text-xs">
          ‹
        </button>
        <span className="text-sm font-medium">{format(month, "MMMM yyyy")}</span>
        <button type="button" onClick={() => setMonth(addMonths(month, 1))} className="px-2 py-1 border border-charcoal/20 rounded text-xs">
          ›
        </button>
      </div>
      <div className="grid grid-cols-7 text-[10px] uppercase text-charcoal/50 text-center mb-1">
        {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
          <span key={i}>{d}</span>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {days.map((d) => {
          const key = format(d, "yyyy-MM-dd");
          const on = chosen.has(key);
          return (
            <button
              key={key}
              type="button"
              onClick={(e) => click(key, e.shiftKey)}
              className={`w-9 h-9 rounded-md text-xs ${
                on
                  ? "bg-charcoal text-ivory"
                  : isSameMonth(d, month)
                  ? "hover:bg-beige"
                  : "text-charcoal/30 hover:bg-beige"
              }`}
            >
              {format(d, "d")}
            </button>
          );
        })}
      </div>
      <div className="flex items-center justify-between mt-2 text-xs text-charcoal/60">
        <span>
          {selected.length === 0 ? "Tap days to select them" : `${selected.length} day${selected.length === 1 ? "" : "s"} selected`}
        </span>
        {selected.length > 0 && (
          <button type="button" onClick={() => onChange([])} className="text-gold">
            Clear
          </button>
        )}
      </div>
      <p className="text-[10px] text-charcoal/40 mt-1">Tip: hold Shift and tap another day to select a whole stretch.</p>
    </div>
  );
}
