import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import MapView from "../components/MapView";
import { useDriverLocationSharing } from "../hooks/useDriverLocationSharing";
import { STATUS_LABEL, isPast } from "../lib/constants";
import { formatINR } from "../lib/fare";
import type { Booking, VehicleCategory } from "../types";

const NEXT: Record<string, [string, string]> = {
  assigned: ["arriving", "Start driving to pickup"],
  arriving: ["arrived", "I have arrived at pickup"],
  arrived: ["picked_up", "Goods picked up"],
  picked_up: ["started", "Start trip"],
  started: ["completed", "Complete trip"],
};

export default function Job() {
  const { id } = useParams();
  const { user } = useAuth();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [cat, setCat] = useState<VehicleCategory | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    supabase.from("bookings").select("*").eq("id", id).maybeSingle().then(({ data }) => {
      setBooking(data as Booking);
      if (data) supabase.from("vehicle_categories").select("*").eq("id", (data as Booking).category_id).maybeSingle().then(({ data: c }) => setCat((c ?? null) as VehicleCategory | null));
    });
    const ch = supabase.channel(`job-${id}`).on("postgres_changes", { event: "UPDATE", schema: "public", table: "bookings", filter: `id=eq.${id}` }, (p) => setBooking(p.new as Booking)).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [id]);

  // Real GPS sharing for the whole time this job is active (not completed/cancelled).
  const { pos, error: locError } = useDriverLocationSharing(user?.id, Boolean(booking && !isPast(booking.status)));

  const advance = async () => {
    if (!booking) return;
    const [next] = NEXT[booking.status] ?? [];
    if (!next) return;
    setBusy(true); setError("");
    const { error: rpcErr } = await supabase.rpc("advance_booking", { p_booking_id: booking.id, p_new_status: next });
    setBusy(false);
    if (rpcErr) setError(rpcErr.message);
  };

  if (!booking) return <p className="muted">Loading…</p>;
  const next = NEXT[booking.status];
  const target = ["picked_up", "started"].includes(booking.status) ? { lat: booking.drop_lat, lng: booking.drop_lng } : { lat: booking.pickup_lat, lng: booking.pickup_lng };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-3">
        <Link to="/requests" className="muted text-sm">← Booking requests</Link>
        <div className="card p-4">
          <div className="flex items-center justify-between"><b className="text-lg">{STATUS_LABEL[booking.status]}</b><span className="muted font-mono text-xs">#{booking.id.slice(0, 8).toUpperCase()}</span></div>
          <div className="mt-2 text-sm"><b>{booking.pickup_address}</b><div className="muted">→ {booking.drop_address}</div></div>
          <div className="muted mt-2 text-sm">{booking.goods_description} · {booking.weight_kg} kg · {booking.item_count} item(s)</div>
          {booking.instructions && <div className="mt-1 text-sm">📝 {booking.instructions}</div>}
          <div className="muted mt-2 flex justify-between text-xs"><span>{(booking.distance_meters / 1000).toFixed(1)} km · {booking.scheduled_for.replace("T", " ")}</span><b className="font-display text-xl font-extrabold text-brand-500">{formatINR(booking.estimated_fare)}</b></div>
          {locError && <p className="mt-2 text-sm text-red-500">{locError}</p>}
          {booking.status === "cancelled" && <div className="mt-3 rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-sm">The customer cancelled this booking.</div>}
          <div className="mt-3 flex flex-wrap gap-2">
            {!isPast(booking.status) && <a className="btn-ghost !px-3 !py-2 text-sm" target="_blank" rel="noopener" href={`https://www.openstreetmap.org/directions?from=&to=${target.lat}%2C${target.lng}`}>🧭 Navigate</a>}
          </div>
          {error && <p className="mt-2 text-sm text-red-500">{error}</p>}
          {next && booking.status !== "cancelled" && <button className="btn-primary mt-3 w-full" disabled={busy} onClick={advance}>{busy ? "Updating…" : next[1]}</button>}
        </div>
      </div>
      <div className="lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)]">
        <MapView className="h-[420px] lg:h-full" pickup={{ lat: booking.pickup_lat, lng: booking.pickup_lng }} drop={{ lat: booking.drop_lat, lng: booking.drop_lng }} vehicle={pos ? { pos, emoji: cat?.emoji ?? "🚚" } : null} />
      </div>
    </div>
  );
}
