"use client";

import { useEffect, useMemo, useState } from "react";
import TeamAuthGuard, { useTeamMember } from "@/components/TeamAuthGuard";
import { supabase } from "@/lib/supabaseClient";
import { Booking, BookingStylist, Client, Stylist } from "@/lib/types";
import { format, parseISO } from "date-fns";

type Job = {
  id: string;
  brideName: string;
  weddingDate: string | null;
  role: "lead" | "assist";
  percent: number;
  cut: number;
  paid: boolean;
  paidAt: string | null;
};

function money(n: number) {
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

function Earnings() {
  const { stylistId } = useTeamMember();
  const [loading, setLoading] = useState(true);
  const [stylist, setStylist] = useState<Stylist | null>(null);
  const [jobs, setJobs] = useState<Job[]>([]);
  const thisYear = new Date().getFullYear();
  const [year, setYear] = useState(thisYear);

  useEffect(() => {
    async function load() {
      const { data: me } = await supabase.from("stylists").select("*").eq("id", stylistId).maybeSingle();
      const st = (me as Stylist) ?? null;
      setStylist(st);
      const { data: assignments } = await supabase.from("booking_stylists").select("*").eq("stylist_id", stylistId);
      const mine = (assignments as BookingStylist[]) ?? [];
      if (!st || mine.length === 0) {
        setLoading(false);
        return;
      }
      const { data: bookingData } = await supabase
        .from("bookings")
        .select("*")
        .in("id", mine.map((a) => a.booking_id))
        .in("status", ["booked", "completed"]);
      const bookings = (bookingData as Booking[]) ?? [];
      const clientIds = Array.from(new Set(bookings.map((b) => b.client_id)));
      const { data: clientData } =
        clientIds.length > 0 ? await supabase.from("clients").select("*").in("id", clientIds) : { data: [] };
      const clients = new Map(((clientData as Client[]) ?? []).map((c) => [c.id, c]));
      const percent = Number(st.pay_percentage) || 0;
      const list: Job[] = bookings.map((b) => {
        const a = mine.find((x) => x.booking_id === b.id)!;
        return {
          id: a.id,
          brideName: clients.get(b.client_id)?.bride_name ?? "Wedding",
          weddingDate: clients.get(b.client_id)?.wedding_date ?? null,
          role: a.role ?? "lead",
          percent,
          cut: ((Number(b.contract_total) || 0) * percent) / 100,
          paid: a.payout_paid ?? false,
          paidAt: a.payout_paid_at ?? null,
        };
      });
      list.sort((a, b) => (b.weddingDate ?? "").localeCompare(a.weddingDate ?? ""));
      setJobs(list);
      setLoading(false);
    }
    load();
  }, [stylistId]);

  const tracked = !!stylist && stylist.is_1099 && Number(stylist.pay_percentage) > 0;
  const paidYearOf = (j: Job) => {
    const d = j.paidAt ?? j.weddingDate;
    return d ? new Date(d).getFullYear() : null;
  };
  const years = useMemo(() => {
    const s = new Set<number>([thisYear]);
    jobs.forEach((j) => {
      if (j.paid) {
        const y = paidYearOf(j);
        if (y) s.add(y);
      }
    });
    return Array.from(s).sort((a, b) => b - a);
  }, [jobs, thisYear]);

  const paidThisYear = jobs.filter((j) => j.paid && paidYearOf(j) === year).reduce((n, j) => n + j.cut, 0);
  const owed = jobs.filter((j) => !j.paid).reduce((n, j) => n + j.cut, 0);
  const paidAllTime = jobs.filter((j) => j.paid).reduce((n, j) => n + j.cut, 0);
  const visible = jobs.filter((j) => (j.paid ? paidYearOf(j) === year : true));

  if (loading) return <p className="text-charcoal/60">Loading...</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-script text-4xl leading-tight mb-1">My earnings</h1>
          <p className="text-charcoal/60 text-sm">Your commission on each wedding and what you&apos;ve been paid.</p>
        </div>
        <label className="text-sm">
          <span className="block text-charcoal/60 mb-1">Year</span>
          <select
            value={year}
            onChange={(e) => setYear(Number(e.target.value))}
            className="border border-charcoal/20 rounded-md px-3 py-1.5 bg-white"
          >
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      {!tracked ? (
        <p className="text-sm text-charcoal/60">
          Your studio hasn&apos;t set up commission tracking for you yet. Ask them to add your pay % on the Stylists page.
        </p>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <div className="bg-white border border-charcoal/10 rounded-xl p-5">
              <p className="text-xs text-charcoal/50 uppercase tracking-wide mb-1">Paid in {year}</p>
              <p className="font-serif text-2xl">{money(paidThisYear)}</p>
            </div>
            <div className="bg-white border border-charcoal/10 rounded-xl p-5">
              <p className="text-xs text-charcoal/50 uppercase tracking-wide mb-1">Owed to you</p>
              <p className="font-serif text-2xl">{money(owed)}</p>
            </div>
            <div className="bg-white border border-charcoal/10 rounded-xl p-5">
              <p className="text-xs text-charcoal/50 uppercase tracking-wide mb-1">Paid all-time</p>
              <p className="font-serif text-2xl">{money(paidAllTime)}</p>
            </div>
          </div>

          {visible.length === 0 ? (
            <p className="text-sm text-charcoal/60">No jobs to show for {year}.</p>
          ) : (
            <div className="bg-white border border-charcoal/10 rounded-xl divide-y divide-charcoal/10">
              {visible.map((j) => (
                <div key={j.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 text-sm">
                  <div>
                    <span className="font-medium">{j.brideName}</span>
                    <span className="text-charcoal/60 ml-2">
                      {j.weddingDate ? format(parseISO(j.weddingDate), "MMM d, yyyy") : "No date set"}
                    </span>
                    <span className="text-[10px] uppercase tracking-wide bg-beige text-charcoal/70 px-1.5 py-0.5 rounded ml-2">
                      {j.role === "lead" ? "Lead" : "Assist"}
                    </span>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-charcoal/60">{j.percent}%</span>
                    <span className="font-medium w-24 text-right">{money(j.cut)}</span>
                    <span
                      className={`text-xs px-2.5 py-1 rounded-full border whitespace-nowrap ${
                        j.paid
                          ? "bg-green-50 text-green-700 border-green-200"
                          : "bg-ivory text-charcoal/70 border-charcoal/20"
                      }`}
                    >
                      {j.paid && j.paidAt ? `Paid ${format(new Date(j.paidAt), "MMM d")}` : j.paid ? "Paid" : "Owed"}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
          <p className="text-xs text-charcoal/50 max-w-2xl">
            Amounts come from what your studio has recorded. If something looks off, check with your studio owner.
          </p>
        </>
      )}
    </div>
  );
}

export default function TeamEarningsPage() {
  return (
    <TeamAuthGuard>
      <Earnings />
    </TeamAuthGuard>
  );
}
