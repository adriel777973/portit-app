import { useEffect, useState } from "react";
import { useSearchParams, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { STATUS_LABEL, isPast } from "../lib/constants";
import { formatINR } from "../lib/fare";
import type { Booking, VehicleCategory } from "../types";

export default function Bookings() {
  const { user } = useAuth();
  const [params, setParams] = useSearchParams();
  const tab = params.get("tab") === "previous" ? "previous" : "upcoming";
  const [rows, setRows] = useState<Booking[] | null>(null);
  const [cats, setCats] = useState<Record<string, VehicleCategory>>({});
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => { supabase.from("vehicle_categories").select("*").then(({ data }) => setCats(Object.fromEntries(((data ?? []) as VehicleCategory[]).map((c) => [c.id, c])))); }, []);
  useEffect(() => {
    if (!user) return;
    const load = () => supabase.from("bookings").select("*").eq("customer_id", user.id).order("created_at", { ascending: false }).then(({ data }) => setRows((data ?? []) as Booking[]));
    load();
    const ch = supabase.channel("my-bookings").on("postgres_changes", { event: "*", schema: "public", table: "bookings", filter: `customer_id=eq.${user.id}` }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id]);

  const shown = (rows ?? []).filter((r) => (tab === "previous" ? isPast(r.status) : !isPast(r.status)));

  const cancel = async (id: string) => {
    setBusy(id);
    const { error } = await supabase.rpc("cancel_booking", { p_booking_id: id });
    setBusy(null);
    if (error) alert("Could not cancel: " + error.message);
  };

  return (
    <div className="space-y-4">
      <h1 className="font-display text-2xl font-extrabold">My bookings</h1>
      <div className="flex gap-2">
        {(["upcoming", "previous"] as const).map((t) => (
          <button key={t} className={`btn-ghost capitalize ${tab === t ? "!bg-brand-500 !text-white" : ""}`} onClick={() => setParams({ tab: t })}>{t === "previous" ? "Previous trips" : "Upcoming"}</button>
        ))}
      </div>
      {rows === null && <p className="muted text-sm">Loading…</p>}
      {rows && shown.length === 0 && <p className="muted text-sm">Nothing here yet.</p>}
      <ul className="space-y-3">
        {shown.map((b) => (
          <li key={b.id} className="card p-4 text-sm">
            <div className="flex items-center justify-between">
              <span className="muted font-mono text-xs">#{b.id.slice(0, 8).toUpperCase()}</span>
              <span className="rounded-full bg-brand-500/10 px-2 py-0.5 text-xs font-semibold text-brand-600">{STATUS_LABEL[b.status]}</span>
            </div>
            <div className="mt-2 font-medium">{b.pickup_address}</div>
            <div className="muted">→ {b.drop_address}</div>
            {b.driver_name && <div className="mt-1 text-xs">🚚 {b.driver_name} · {b.vehicle_reg}</div>}
            <div className="muted mt-2 flex justify-between text-xs">
              <span>{cats[b.category_id]?.name ?? b.category_id} · {(b.distance_meters / 1000).toFixed(1)} km</span>
              <span className="font-semibold">{formatINR(b.estimated_fare)}</span>
            </div>
            <div className="mt-2 flex gap-2">
              {!isPast(b.status) && <Link to={`/track/${b.id}`} className="btn-primary !px-3 !py-1.5 text-xs">Track</Link>}
              {["searching", "assigned", "arriving"].includes(b.status) && (
                <button className="btn-danger !px-3 !py-1.5 text-xs" disabled={busy === b.id} onClick={() => cancel(b.id)}>Cancel</button>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
