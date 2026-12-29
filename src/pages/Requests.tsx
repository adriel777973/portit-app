import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { getCurrentPosition } from "../lib/geo";
import { km } from "../lib/fare";
import { formatINR } from "../lib/fare";
import { NEARBY_KM } from "../lib/constants";
import type { Booking, DriverDetails, VehicleCategory } from "../types";

export default function Requests() {
  const { user } = useAuth();
  const nav = useNavigate();
  const [driver, setDriver] = useState<DriverDetails | null>(null);
  const [cat, setCat] = useState<VehicleCategory | null>(null);
  const [open, setOpen] = useState<Booking[]>([]);
  const [me, setMe] = useState<{ lat: number; lng: number } | null>(null);
  const [error, setError] = useState("");
  const [accepting, setAccepting] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    supabase.from("driver_details").select("*").eq("id", user.id).maybeSingle().then(({ data }) => {
      const d = data as DriverDetails | null; setDriver(d);
      if (d) supabase.from("vehicle_categories").select("*").eq("id", d.vehicle_category).maybeSingle().then(({ data: c }) => setCat((c ?? null) as VehicleCategory | null));
    });
    supabase.from("bookings").select("id,status").eq("driver_id", user.id).neq("status", "completed").neq("status", "cancelled").maybeSingle().then(({ data }) => setActiveJobId((data as any)?.id ?? null));
    getCurrentPosition().then(setMe).catch((e) => setError(e.message));
  }, [user?.id]);

  useEffect(() => {
    if (!driver || driver.status !== "approved") return;
    const load = () => supabase.from("bookings").select("*").eq("status", "searching").eq("category_id", driver.vehicle_category).order("created_at", { ascending: true }).then(({ data }) => setOpen((data ?? []) as Booking[]));
    load();
    const ch = supabase.channel("open-bookings").on("postgres_changes", { event: "*", schema: "public", table: "bookings", filter: `category_id=eq.${driver.vehicle_category}` }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [driver?.vehicle_category, driver?.status]);

  const accept = async (id: string) => {
    setAccepting(id); setError("");
    const { error: rpcErr } = await supabase.rpc("accept_booking", { p_booking_id: id });
    setAccepting(null);
    if (rpcErr) { setError(rpcErr.message); return; } // e.g. "This booking is no longer available" if another driver was faster
    nav(`/job/${id}`);
  };

  if (!driver) return <p className="muted">Loading…</p>;
  if (driver.status !== "approved") return <div className="rounded-xl border border-amber-400/50 bg-amber-400/10 p-4 text-sm">Only approved drivers can see booking requests.</div>;
  if (!driver.online) return <div className="space-y-2"><h1 className="font-display text-2xl font-extrabold">Booking requests</h1><p className="muted">You are offline. Go online from Driver Home to see requests.</p></div>;
  if (activeJobId) return <div className="rounded-xl border border-amber-400/50 bg-amber-400/10 p-4 text-sm">Finish your active job first. <a className="text-brand-500" href={`#/job/${activeJobId}`} onClick={(e) => { e.preventDefault(); nav(`/job/${activeJobId}`); }}>Open job</a></div>;

  const rows = open.map((b) => ({ b, dist: me ? km(me, { lat: b.pickup_lat, lng: b.pickup_lng }) : null })).filter((x) => x.dist == null || x.dist <= NEARBY_KM).sort((a, b) => (a.dist ?? 0) - (b.dist ?? 0));

  return (
    <div className="max-w-xl space-y-4">
      <h1 className="font-display text-2xl font-extrabold">Booking requests</h1>
      <p className="muted text-sm">{cat?.name ?? driver.vehicle_category} requests within {NEARBY_KM} km of you{me ? "" : " (waiting for your location…)"}.</p>
      {error && <p className="text-sm text-red-500">{error}</p>}
      {rows.length === 0 && <div className="card p-4"><p className="muted m-0">No open requests right now. New ones appear here as soon as a customer books.</p></div>}
      {rows.map(({ b, dist }) => (
        <div key={b.id} className="card p-4">
          <div className="flex items-center justify-between"><b className="font-display text-xl font-extrabold text-brand-500">{formatINR(b.estimated_fare)}</b>{dist != null && <span className="rounded-full bg-brand-500/10 px-2 py-0.5 text-xs font-semibold text-brand-600">{dist.toFixed(1)} km away</span>}</div>
          <div className="mt-2 font-medium">{b.pickup_address}</div>
          <div className="muted">→ {b.drop_address}</div>
          <div className="muted mt-1 text-xs">{(b.distance_meters / 1000).toFixed(1)} km trip · {b.goods_description} · {b.weight_kg} kg · {b.item_count} item(s) · {b.scheduled_for.replace("T", " ")}</div>
          {b.instructions && <div className="mt-1 text-sm">📝 {b.instructions}</div>}
          <button className="btn-primary mt-3" disabled={accepting === b.id} onClick={() => accept(b.id)}>{accepting === b.id ? "Accepting…" : "Accept"}</button>
        </div>
      ))}
    </div>
  );
}
