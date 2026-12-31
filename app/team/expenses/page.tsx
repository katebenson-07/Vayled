"use client";

import { useEffect, useMemo, useState } from "react";
import PageTabs from "@/components/PageTabs";
import TeamAuthGuard, { useTeamMember } from "@/components/TeamAuthGuard";
import { supabase } from "@/lib/supabaseClient";
import { format, parseISO } from "date-fns";

const CATEGORIES = ["Products", "Travel", "Education", "Booth fees", "Kit & tools", "Marketing", "Other"];
const DEFAULT_MILE_RATE = 0.7;
const RATE_KEY = "vayled_team_mile_rate";

type Expense = { id: string; expense_date: string; category: string; amount: number; vendor: string | null; note: string | null };
type Trip = { id: string; trip_date: string; client_name: string | null; from_location: string | null; to_location: string | null; miles: number };

function csv(name: string, lines: (string | number)[][]) {
  const cell = (v: string | number) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
  const url = URL.createObjectURL(new Blob([lines.map((l) => l.map(cell).join(",")).join("\n")], { type: "text/csv" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

const inputCls = "border border-charcoal/20 rounded-md px-2 py-1 focus:outline-none focus:border-charcoal/30";

function ExpensesAndMileage() {
  const { studioId, stylistId } = useTeamMember();
  const thisYear = new Date().getFullYear();
  const [tab, setTab] = useState<"expenses" | "mileage">("expenses");
  const [year, setYear] = useState(thisYear);
  const [expenses, setExpenses] = useState<Expense[]>([]);
  const [trips, setTrips] = useState<Trip[]>([]);
  const [rate, setRate] = useState(DEFAULT_MILE_RATE);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const today = format(new Date(), "yyyy-MM-dd");
  const [form, setForm] = useState({ expense_date: today, category: CATEGORIES[0], amount: "", vendor: "", note: "" });
  const [tripForm, setTripForm] = useState({ trip_date: today, client_name: "", from_location: "", to_location: "", miles: "" });

  useEffect(() => {
    try {
      const saved = Number(localStorage.getItem(RATE_KEY));
      if (saved > 0) setRate(saved);
    } catch {}
    async function load() {
      const [{ data: e, error: e1 }, { data: t, error: e2 }] = await Promise.all([
        supabase.from("stylist_expenses").select("*").eq("stylist_id", stylistId).order("expense_date", { ascending: false }),
        supabase.from("stylist_mileage_trips").select("*").eq("stylist_id", stylistId).order("trip_date", { ascending: false }),
      ]);
      if (e1 || e2) setError("This page isn't set up yet. Ask your studio owner to finish setup.");
      setExpenses((e as Expense[]) ?? []);
      setTrips((t as Trip[]) ?? []);
      setLoading(false);
    }
    load();
  }, [stylistId]);

  function changeRate(v: number) {
    setRate(v);
    try {
      localStorage.setItem(RATE_KEY, String(v));
    } catch {}
  }

  async function addExpense(ev: React.FormEvent) {
    ev.preventDefault();
    if (!form.amount) return;
    setError(null);
    const { data, error: err } = await supabase
      .from("stylist_expenses")
      .insert({
        studio_id: studioId,
        stylist_id: stylistId,
        expense_date: form.expense_date,
        category: form.category,
        amount: parseFloat(form.amount) || 0,
        vendor: form.vendor || null,
        note: form.note || null,
      })
      .select()
      .single();
    if (err) return setError("Couldn't save that expense. Please try again.");
    setExpenses([data as Expense, ...expenses]);
    setForm({ ...form, amount: "", vendor: "", note: "" });
  }

  async function addTrip(ev: React.FormEvent) {
    ev.preventDefault();
    if (!tripForm.miles) return;
    setError(null);
    const { data, error: err } = await supabase
      .from("stylist_mileage_trips")
      .insert({
        studio_id: studioId,
        stylist_id: stylistId,
        trip_date: tripForm.trip_date,
        client_name: tripForm.client_name.trim() || null,
        from_location: tripForm.from_location || null,
        to_location: tripForm.to_location || null,
        miles: parseFloat(tripForm.miles) || 0,
      })
      .select()
      .single();
    if (err) return setError("Couldn't save that trip. Please try again.");
    setTrips([data as Trip, ...trips]);
    setTripForm({ ...tripForm, client_name: "", from_location: "", to_location: "", miles: "" });
  }

  async function removeExpense(id: string) {
    await supabase.from("stylist_expenses").delete().eq("id", id);
    setExpenses(expenses.filter((x) => x.id !== id));
  }
  async function removeTrip(id: string) {
    await supabase.from("stylist_mileage_trips").delete().eq("id", id);
    setTrips(trips.filter((x) => x.id !== id));
  }

  const years = useMemo(() => {
    const s = new Set<number>([thisYear]);
    expenses.forEach((x) => s.add(parseISO(x.expense_date).getFullYear()));
    trips.forEach((x) => s.add(parseISO(x.trip_date).getFullYear()));
    return Array.from(s).sort((a, b) => b - a);
  }, [expenses, trips, thisYear]);

  const yExpenses = expenses.filter((x) => parseISO(x.expense_date).getFullYear() === year);
  const yTrips = trips.filter((x) => parseISO(x.trip_date).getFullYear() === year);
  const totalExpenses = yExpenses.reduce((n, x) => n + Number(x.amount), 0);
  const totalMiles = yTrips.reduce((n, x) => n + Number(x.miles), 0);
  const mileDeduction = totalMiles * rate;

  if (loading) return <p className="text-charcoal/60">Loading...</p>;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="font-script text-4xl leading-tight mb-1">Expenses &amp; mileage</h1>
          <p className="text-charcoal/60 text-sm">
            Your own records for tax time. Only you can see what you log here.
          </p>
        </div>
        <label className="text-sm">
          <span className="block text-charcoal/60 mb-1">Year</span>
          <select value={year} onChange={(e) => setYear(Number(e.target.value))} className="border border-charcoal/20 rounded-md px-3 py-1.5 bg-white">
            {years.map((y) => (
              <option key={y} value={y}>
                {y}
              </option>
            ))}
          </select>
        </label>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="bg-white border border-charcoal/10 rounded-xl p-5">
          <p className="text-xs text-charcoal/50 uppercase tracking-wide mb-1">Expenses in {year}</p>
          <p className="font-serif text-2xl">${totalExpenses.toFixed(2)}</p>
        </div>
        <div className="bg-white border border-charcoal/10 rounded-xl p-5">
          <p className="text-xs text-charcoal/50 uppercase tracking-wide mb-1">Miles in {year}</p>
          <p className="font-serif text-2xl">{totalMiles.toFixed(1)} mi</p>
        </div>
        <div className="bg-white border border-charcoal/10 rounded-xl p-5">
          <p className="text-xs text-charcoal/50 uppercase tracking-wide mb-1">Mileage deduction</p>
          <p className="font-serif text-2xl">${mileDeduction.toFixed(2)}</p>
        </div>
      </div>

      {error && <p className="text-sm text-red-700">{error}</p>}

      <PageTabs
        active={tab}
        onChange={(k) => setTab(k as typeof tab)}
        tabs={[
          { key: "expenses", label: "Expenses" },
          { key: "mileage", label: "Mileage" },
        ]}
      />

      {tab === "expenses" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-5 space-y-4">
          <form onSubmit={addExpense} className="flex flex-wrap items-end gap-2 text-sm">
            <div>
              <label className="block text-charcoal/60 mb-1">Date</label>
              <input type="date" className={inputCls} value={form.expense_date} onChange={(e) => setForm({ ...form, expense_date: e.target.value })} />
            </div>
            <div>
              <label className="block text-charcoal/60 mb-1">Category</label>
              <select className={inputCls} value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
                {CATEGORIES.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-charcoal/60 mb-1">Amount ($)</label>
              <input type="number" step="0.01" min="0" className={`${inputCls} w-24`} value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
            </div>
            <div className="flex-1 min-w-[140px]">
              <label className="block text-charcoal/60 mb-1">Description</label>
              <input className={`${inputCls} w-full`} placeholder="e.g. Lash restock" value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} />
            </div>
            <div>
              <label className="block text-charcoal/60 mb-1">Vendor</label>
              <input className={inputCls} value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })} />
            </div>
            <button type="submit" className="bg-charcoal text-ivory rounded-md px-4 py-1.5 hover:bg-charcoal/90">
              Add
            </button>
          </form>

          <div className="flex justify-end">
            <button
              onClick={() =>
                csv(`my-expenses-${year}.csv`, [
                  ["Date", "Category", "Amount", "Vendor", "Description"],
                  ...yExpenses.map((x) => [x.expense_date, x.category, Number(x.amount).toFixed(2), x.vendor ?? "", x.note ?? ""]),
                  ["Total", "", totalExpenses.toFixed(2), "", ""],
                ])
              }
              className="text-gold text-xs hover:underline"
            >
              Export CSV
            </button>
          </div>

          {yExpenses.length === 0 ? (
            <p className="text-sm text-charcoal/60">No expenses logged for {year}.</p>
          ) : (
            <div className="divide-y divide-charcoal/10 text-sm">
              {yExpenses.map((x) => (
                <div key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <span className="text-charcoal/60 text-xs mr-3">{format(parseISO(x.expense_date), "MMM d")}</span>
                    <span>{x.note || x.vendor || x.category}</span>
                    <span className="text-charcoal/40 text-xs ml-2">{x.category}</span>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums">${Number(x.amount).toFixed(2)}</span>
                    <button onClick={() => removeExpense(x.id)} className="text-red-600 text-xs" aria-label="Delete expense">
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {tab === "mileage" && (
        <section className="bg-white border border-charcoal/10 rounded-xl p-5 space-y-4">
          <div className="flex items-center gap-2 border border-charcoal/20 rounded-md px-3 py-1.5 text-xs w-fit">
            <span className="uppercase tracking-wide text-charcoal/50">Rate</span>
            <span className="text-charcoal/50">$</span>
            <input
              type="number"
              step="0.005"
              min="0"
              value={rate}
              onChange={(e) => changeRate(Number(e.target.value) || 0)}
              className="w-16 bg-transparent focus:outline-none font-medium"
            />
            <span className="text-charcoal/50">/mile</span>
          </div>
          <p className="text-xs text-charcoal/50 -mt-2">Check the current IRS business mileage rate with your tax professional.</p>

          <form onSubmit={addTrip} className="flex flex-wrap items-end gap-2 text-sm">
            <div>
              <label className="block text-charcoal/60 mb-1">Date</label>
              <input type="date" className={inputCls} value={tripForm.trip_date} onChange={(e) => setTripForm({ ...tripForm, trip_date: e.target.value })} />
            </div>
            <div className="flex-1 min-w-[120px]">
              <label className="block text-charcoal/60 mb-1">Client / purpose</label>
              <input className={`${inputCls} w-full`} placeholder="e.g. Sarah M. wedding" value={tripForm.client_name} onChange={(e) => setTripForm({ ...tripForm, client_name: e.target.value })} />
            </div>
            <div>
              <label className="block text-charcoal/60 mb-1">From</label>
              <input className={`${inputCls} w-24`} value={tripForm.from_location} onChange={(e) => setTripForm({ ...tripForm, from_location: e.target.value })} />
            </div>
            <div>
              <label className="block text-charcoal/60 mb-1">To</label>
              <input className={`${inputCls} w-24`} value={tripForm.to_location} onChange={(e) => setTripForm({ ...tripForm, to_location: e.target.value })} />
            </div>
            <div>
              <label className="block text-charcoal/60 mb-1">Miles</label>
              <input type="number" step="0.1" min="0" className={`${inputCls} w-20`} value={tripForm.miles} onChange={(e) => setTripForm({ ...tripForm, miles: e.target.value })} />
            </div>
            <button type="submit" className="bg-charcoal text-ivory rounded-md px-4 py-1.5 hover:bg-charcoal/90">
              Add
            </button>
          </form>

          <div className="flex justify-end">
            <button
              onClick={() =>
                csv(`my-mileage-${year}.csv`, [
                  ["Date", "Client / purpose", "From", "To", "Miles", "Deduction"],
                  ...yTrips.map((x) => [x.trip_date, x.client_name ?? "", x.from_location ?? "", x.to_location ?? "", Number(x.miles).toFixed(1), (Number(x.miles) * rate).toFixed(2)]),
                  ["Total", "", "", "", totalMiles.toFixed(1), mileDeduction.toFixed(2)],
                  ["Rate per mile", rate.toFixed(3)],
                ])
              }
              className="text-gold text-xs hover:underline"
            >
              Export CSV
            </button>
          </div>

          {yTrips.length === 0 ? (
            <p className="text-sm text-charcoal/60">No trips logged for {year}.</p>
          ) : (
            <div className="divide-y divide-charcoal/10 text-sm">
              {yTrips.map((x) => (
                <div key={x.id} className="flex items-center justify-between gap-3 py-2.5">
                  <div className="min-w-0">
                    <span className="text-charcoal/60 text-xs mr-3">{format(parseISO(x.trip_date), "MMM d")}</span>
                    <span>{x.client_name || "Trip"}</span>
                    {(x.from_location || x.to_location) && (
                      <span className="text-charcoal/40 text-xs ml-2">
                        {x.from_location} → {x.to_location}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="tabular-nums">{Number(x.miles).toFixed(1)} mi</span>
                    <span className="tabular-nums text-charcoal/60 w-16 text-right">${(Number(x.miles) * rate).toFixed(2)}</span>
                    <button onClick={() => removeTrip(x.id)} className="text-red-600 text-xs" aria-label="Delete trip">
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}

export default function TeamExpensesPage() {
  return (
    <TeamAuthGuard>
      <ExpensesAndMileage />
    </TeamAuthGuard>
  );
}
