"use client";

import { useEffect, useMemo, useState } from "react";
import { addMonths, format, startOfMonth } from "date-fns";
import { supabase } from "@/lib/supabaseClient";

type MetricKey = "earnings" | "bookings" | "inquiries";
type PeriodKey = "12m" | "6m" | "ytd" | "last";

const PERIODS: { key: PeriodKey; label: string }[] = [
  { key: "12m", label: "Last 12 months" },
  { key: "6m", label: "Last 6 months" },
  { key: "ytd", label: "This year" },
  { key: "last", label: "Last year" },
];

function short(n: number, money: boolean) {
  const prefix = money ? "$" : "";
  if (money && n >= 1000) return `${prefix}${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}K`;
  return `${prefix}${money ? Math.round(n) : n}`;
}

function niceMax(v: number) {
  if (v <= 4) return 4;
  const pow = Math.pow(10, Math.floor(Math.log10(v)));
  const n = v / pow;
  const step = n <= 1 ? 1 : n <= 2 ? 2 : n <= 5 ? 5 : 10;
  return step * pow;
}

/** Smooth line through the points (Catmull-Rom converted to cubic beziers). */
function smoothPath(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return pts.length ? `M${pts[0].x},${pts[0].y}` : "";
  let d = `M${pts[0].x},${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] ?? pts[i];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[i + 2] ?? p2;
    const c1x = p1.x + (p2.x - p0.x) / 6;
    const c1y = p1.y + (p2.y - p0.y) / 6;
    const c2x = p2.x - (p3.x - p1.x) / 6;
    const c2y = p2.y - (p3.y - p1.y) / 6;
    d += ` C${c1x},${c1y} ${c2x},${c2y} ${p2.x},${p2.y}`;
  }
  return d;
}

type BookingRow = { status: string; created_at: string };
type PaymentRow = { amount: number; paid_at: string };

/** Dashboard "Business metrics": earnings, bookings and inquiries over time. */
export default function BusinessMetrics() {
  const [bookings, setBookings] = useState<BookingRow[]>([]);
  const [payments, setPayments] = useState<PaymentRow[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [metric, setMetric] = useState<MetricKey>("earnings");
  const [period, setPeriod] = useState<PeriodKey>("12m");
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    Promise.all([
      supabase.from("bookings").select("status, created_at"),
      supabase.from("payments").select("amount, paid_at"),
    ]).then(([b, p]) => {
      setBookings((b.data as BookingRow[]) ?? []);
      setPayments((p.data as PaymentRow[]) ?? []);
      setLoaded(true);
    });
  }, []);

  const months = useMemo(() => {
    const now = startOfMonth(new Date());
    if (period === "12m") return Array.from({ length: 12 }, (_, i) => addMonths(now, i - 11));
    if (period === "6m") return Array.from({ length: 6 }, (_, i) => addMonths(now, i - 5));
    const year = period === "ytd" ? now.getFullYear() : now.getFullYear() - 1;
    return Array.from({ length: 12 }, (_, i) => new Date(year, i, 1));
  }, [period]);

  const key = (d: Date) => format(d, "yyyy-MM");

  const series = useMemo(() => {
    const idx = new Map(months.map((m, i) => [key(m), i]));
    const out: Record<MetricKey, number[]> = {
      earnings: months.map(() => 0),
      bookings: months.map(() => 0),
      inquiries: months.map(() => 0),
    };
    payments.forEach((p) => {
      const i = idx.get(format(new Date(p.paid_at), "yyyy-MM"));
      if (i !== undefined) out.earnings[i] += Number(p.amount) || 0;
    });
    bookings.forEach((b) => {
      const i = idx.get(format(new Date(b.created_at), "yyyy-MM"));
      if (i === undefined) return;
      out.inquiries[i] += 1;
      if (b.status === "booked" || b.status === "completed") out.bookings[i] += 1;
    });
    return out;
  }, [months, payments, bookings]);

  const totals: Record<MetricKey, number> = {
    earnings: series.earnings.reduce((a, b) => a + b, 0),
    bookings: series.bookings.reduce((a, b) => a + b, 0),
    inquiries: series.inquiries.reduce((a, b) => a + b, 0),
  };

  const data = series[metric];
  const isMoney = metric === "earnings";
  const W = 800;
  const H = 240;
  const padL = 36;
  const padR = 12;
  const padT = 12;
  const padB = 28;
  const max = niceMax(Math.max(...data, 0));
  const xAt = (i: number) => padL + (data.length === 1 ? 0 : (i * (W - padL - padR)) / (data.length - 1));
  const yAt = (v: number) => padT + (1 - v / max) * (H - padT - padB);
  const pts = data.map((v, i) => ({ x: xAt(i), y: yAt(v) }));
  const line = smoothPath(pts);
  const area = pts.length ? `${line} L${pts[pts.length - 1].x},${H - padB} L${pts[0].x},${H - padB} Z` : "";
  const ticks = [0, 0.25, 0.5, 0.75, 1].map((t) => t * max);

  const tabs: { key: MetricKey; label: string; money: boolean }[] = [
    { key: "earnings", label: "Earnings", money: true },
    { key: "bookings", label: "Bookings", money: false },
    { key: "inquiries", label: "Inquiries", money: false },
  ];

  function onMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const x = ((e.clientX - rect.left) / rect.width) * W;
    let best = 0;
    pts.forEach((p, i) => {
      if (Math.abs(p.x - x) < Math.abs(pts[best].x - x)) best = i;
    });
    setHover(best);
  }

  return (
    <section className="bg-white border border-charcoal/10 rounded-xl p-6">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <h2 className="text-xs uppercase tracking-widest-lg text-charcoal/50">Business metrics</h2>
        <select
          value={period}
          onChange={(e) => setPeriod(e.target.value as PeriodKey)}
          className="border border-charcoal/20 rounded-md px-2 py-1 text-sm bg-white focus:outline-none"
          aria-label="Time period"
        >
          {PERIODS.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex gap-6 border-b border-charcoal/10 mb-4 overflow-x-auto">
        {tabs.map((t) => (
          <button
            key={t.key}
            onClick={() => {
              setMetric(t.key);
              setHover(null);
            }}
            className={`pb-3 -mb-px text-sm whitespace-nowrap border-b-2 transition-colors ${
              metric === t.key ? "border-charcoal text-charcoal" : "border-transparent text-charcoal/50 hover:text-charcoal"
            }`}
          >
            <span className="font-semibold">{short(totals[t.key], t.money)}</span> {t.label}
          </button>
        ))}
      </div>

      {!loaded ? (
        <p className="text-sm text-charcoal/50 py-10 text-center">Loading...</p>
      ) : (
        <div className="relative">
          <svg
            viewBox={`0 0 ${W} ${H}`}
            className="w-full h-auto text-charcoal"
            onMouseMove={onMove}
            onMouseLeave={() => setHover(null)}
            role="img"
            aria-label={`${metric} by month`}
          >
            {ticks.map((t, i) => (
              <g key={i}>
                <line x1={padL} x2={W - padR} y1={yAt(t)} y2={yAt(t)} stroke="currentColor" strokeOpacity="0.12" strokeDasharray="4 4" />
                <text x={padL - 8} y={yAt(t) + 4} textAnchor="end" fontSize="11" fill="currentColor" fillOpacity="0.5">
                  {short(t, isMoney)}
                </text>
              </g>
            ))}
            {area && <path d={area} fill="currentColor" fillOpacity="0.08" />}
            {line && <path d={line} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />}
            {months.map((m, i) => (
              <text key={i} x={xAt(i)} y={H - 8} textAnchor="middle" fontSize="11" fill="currentColor" fillOpacity="0.5">
                {format(m, "MMM")}
              </text>
            ))}
            {hover !== null && (
              <g>
                <line x1={pts[hover].x} x2={pts[hover].x} y1={padT} y2={H - padB} stroke="currentColor" strokeOpacity="0.25" />
                <circle cx={pts[hover].x} cy={pts[hover].y} r="5" fill="currentColor" />
              </g>
            )}
          </svg>
          {hover !== null && (
            <div
              className="absolute -translate-x-1/2 -translate-y-full bg-charcoal text-ivory text-xs rounded-md px-2.5 py-1.5 pointer-events-none whitespace-nowrap"
              style={{ left: `${(pts[hover].x / W) * 100}%`, top: `${(pts[hover].y / H) * 100}%` }}
            >
              {format(months[hover], "MMM yyyy")}: {isMoney ? `$${Math.round(data[hover]).toLocaleString()}` : data[hover]}
            </div>
          )}
        </div>
      )}
      <p className="text-xs text-charcoal/40 mt-2">
        Earnings are payments you&apos;ve recorded. Bookings and inquiries are counted by the month they came in.
      </p>
    </section>
  );
}
