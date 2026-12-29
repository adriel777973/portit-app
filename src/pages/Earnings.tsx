import { useEffect, useState } from "react";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { formatINR } from "../lib/fare";
import type { Booking } from "../types";

export default function Earnings() {
  const { user } = useAuth();
  const [done, setDone] = useState<Booking[]>([]);
  useEffect(() => { if (user) supabase.from("bookings").select("*").eq("driver_id", user.id).eq("status", "completed").order("updated_at", { ascending: false }).then(({ data }) => setDone((data ?? []) as Booking[])); }, [user?.id]);

  const now = new Date(); const sod = new Date(now); sod.setHours(0, 0, 0, 0);
  const wk = new Date(sod); wk.setDate(wk.getDate() - ((wk.getDay() + 6) % 7));
  const mo = new Date(now.getFullYear(), now.getMonth(), 1);
  const sum = (since: Date) => done.filter((b) => new Date(b.updated_at) >= since).reduce((s, b) => s + b.estimated_fare, 0);

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="font-display text-2xl font-extrabold">Earnings</h1>
      <div className="grid grid-cols-3 gap-3 text-center">
        {[["Today", sod], ["This week", wk], ["This month", mo]].map(([l, d]: any) => (
          <div key={l} className="card p-3"><div className="font-display text-xl font-extrabold">{formatINR(sum(d))}</div><div className="muted text-xs">{l}</div></div>
        ))}
      </div>
      <h2 className="font-display text-lg font-bold">Completed trips ({done.length})</h2>
      {done.length === 0 && <p className="muted text-sm">No completed trips yet.</p>}
      <ul className="space-y-2">
        {done.map((b) => (
          <li key={b.id} className="card p-3 text-sm">
            <div className="flex justify-between"><b>{b.pickup_address.split(",")[0]} → {b.drop_address.split(",")[0]}</b><b>{formatINR(b.estimated_fare)}</b></div>
            <div className="muted text-xs">{new Date(b.updated_at).toLocaleString()}</div>
          </li>
        ))}
      </ul>
      <p className="muted text-xs">Amounts are booked fares. Payment collection, commission and payout history are not part of this version.</p>
    </div>
  );
}
