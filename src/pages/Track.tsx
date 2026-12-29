import { useEffect, useState } from "react";
import { useParams, Link } from "react-router-dom";
import { supabase } from "../lib/supabase";
import MapView from "../components/MapView";
import { Spinner } from "../components/Loader";
import { FLOW, STATUS_LABEL, isPast } from "../lib/constants";
import { formatINR, formatDuration } from "../lib/fare";
import { getRoute } from "../lib/geo";
import type { Booking, DriverLocation, VehicleCategory } from "../types";

export default function Track() {
  const { id } = useParams();
  const [booking, setBooking] = useState<Booking | null>(null);
  const [cat, setCat] = useState<VehicleCategory | null>(null);
  const [loc, setLoc] = useState<DriverLocation | null>(null);
  const [eta, setEta] = useState<{ meters: number; seconds: number; coords: { lat: number; lng: number }[] } | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!id) return;
    let cancelled = false;
    supabase.from("bookings").select("*").eq("id", id).maybeSingle().then(({ data }) => {
      if (cancelled) return;
      if (!data) { setNotFound(true); return; }
      setBooking(data as Booking);
      supabase.from("vehicle_categories").select("*").eq("id", (data as Booking).category_id).maybeSingle().then(({ data: c }) => setCat((c ?? null) as VehicleCategory | null));
    });
    const ch = supabase
      .channel(`booking-${id}`)
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "bookings", filter: `id=eq.${id}` }, (payload) => setBooking(payload.new as Booking))
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [id]);

  // Subscribe to the assigned driver's live position only while the job is active.
  useEffect(() => {
    if (!booking?.driver_id || isPast(booking.status)) { setLoc(null); return; }
    let cancelled = false;
    supabase.from("driver_locations").select("*").eq("driver_id", booking.driver_id).maybeSingle().then(({ data }) => { if (!cancelled) setLoc((data ?? null) as DriverLocation | null); });
    const ch = supabase
      .channel(`driver-loc-${booking.driver_id}`)
      .on("postgres_changes", { event: "*", schema: "public", table: "driver_locations", filter: `driver_id=eq.${booking.driver_id}` }, (payload) => setLoc(payload.new as DriverLocation))
      .subscribe();
    return () => { cancelled = true; supabase.removeChannel(ch); };
  }, [booking?.driver_id, booking?.status]);

  // Recompute a real ETA from the driver's current position every ~20s.
  useEffect(() => {
    if (!booking || !loc || isPast(booking.status) || !["assigned", "arriving", "arrived", "picked_up", "started"].includes(booking.status)) { setEta(null); return; }
    const target = ["picked_up", "started"].includes(booking.status) ? { lat: booking.drop_lat, lng: booking.drop_lng } : { lat: booking.pickup_lat, lng: booking.pickup_lng };
    let cancelled = false;
    getRoute({ lat: loc.lat, lng: loc.lng }, target).then((r) => !cancelled && setEta(r)).catch(() => {});
    const t = setInterval(() => { getRoute({ lat: loc.lat, lng: loc.lng }, target).then((r) => !cancelled && setEta(r)).catch(() => {}); }, 20000);
    return () => { cancelled = true; clearInterval(t); };
  }, [booking?.status, loc?.lat, loc?.lng]);

  const cancel = async () => {
    if (!id) return;
    setBusy(true);
    const { error } = await supabase.rpc("cancel_booking", { p_booking_id: id });
    setBusy(false);
    if (error) alert("Could not cancel: " + error.message);
  };

  if (notFound) return <p className="text-red-500">Booking not found.</p>;
  if (!booking) return <div className="flex items-center gap-2 text-sm"><Spinner size={16} /> Loading…</div>;

  const cur = FLOW.indexOf(booking.status as any);
  const age = loc ? Math.round((Date.now() - new Date(loc.updated_at).getTime()) / 1000) : null;

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-3">
        <Link to="/bookings" className="muted text-sm">← My bookings</Link>
        <div className="card p-4">
          <div className="flex items-center justify-between"><b className="text-lg">{STATUS_LABEL[booking.status]}</b><span className="muted font-mono text-xs">#{booking.id.slice(0, 8).toUpperCase()}</span></div>
          {booking.status === "searching" && <p className="muted mt-2 text-sm">Your booking is live in the database and visible to every online, approved driver in this vehicle category. Nobody is assigned until a real driver accepts it — this can take a while if none are online nearby yet.</p>}
          {booking.status === "cancelled" ? (
            <p className="muted mt-2 text-sm">This booking was cancelled.</p>
          ) : (
            <div className="mt-3 space-y-1.5">
              {FLOW.map((s, i) => (
                <div key={s} className={`flex items-center gap-2 text-sm ${i < cur || booking.status === "completed" ? "" : i === cur ? "font-semibold text-brand-500" : "muted"}`}>
                  <span className="h-2.5 w-2.5 rounded-full" style={{ background: i <= cur || booking.status === "completed" ? "#f97316" : "var(--border)" }} />
                  {STATUS_LABEL[s]}
                </div>
              ))}
            </div>
          )}
          {booking.driver_id && !isPast(booking.status) && (
            <div className="card mt-3 p-3" style={{ boxShadow: "none" }}>
              <b>{booking.driver_name || "Your driver"}</b>
              <div className="muted text-sm">{cat?.name} · {booking.vehicle_reg}</div>
              <div className="mt-2 text-sm">{eta ? `🕒 ${formatDuration(eta.seconds)} · ${(eta.meters / 1000).toFixed(1)} km ${["picked_up", "started"].includes(booking.status) ? "to drop" : "to pickup"}` : "Calculating ETA…"}</div>
              <div className="muted text-xs">{loc ? (age && age > 120 ? `Driver location last updated ${Math.round(age / 60)} min ago` : "Live location from the driver's phone") : "The driver has not shared a location yet."}</div>
              {booking.driver_phone && <a className="btn-primary mt-2 inline-block !px-4 !py-2 text-sm" href={`tel:${booking.driver_phone}`}>📞 Call driver</a>}
            </div>
          )}
          <div className="mt-3 text-sm"><b>{booking.pickup_address}</b><div className="muted">→ {booking.drop_address}</div></div>
          <div className="muted mt-2 flex justify-between text-xs"><span>{cat?.name} · {(booking.distance_meters / 1000).toFixed(1)} km</span><b style={{ color: "var(--text)" }}>{formatINR(booking.estimated_fare)}</b></div>
          {["searching", "assigned", "arriving"].includes(booking.status) && <button className="btn-danger mt-3 w-full" disabled={busy} onClick={cancel}>{busy ? <Spinner /> : "Cancel booking"}</button>}
        </div>
      </div>
      <div className="lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)]">
        <MapView
          className="h-[420px] lg:h-full"
          pickup={{ lat: booking.pickup_lat, lng: booking.pickup_lng }}
          drop={{ lat: booking.drop_lat, lng: booking.drop_lng }}
          vehicle={loc && !isPast(booking.status) ? { pos: { lat: loc.lat, lng: loc.lng }, emoji: cat?.emoji ?? "🚚" } : null}
          routeCoords={eta?.coords ?? null}
        />
      </div>
    </div>
  );
}
