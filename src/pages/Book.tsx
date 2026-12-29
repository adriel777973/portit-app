import { useEffect, useMemo, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import MapView from "../components/MapView";
import PlaceInput from "../components/PlaceInput";
import { Spinner } from "../components/Loader";
import { useLocation } from "../hooks/useLocation";
import { inServiceArea } from "../lib/constants";
import { estimateFare, formatINR, formatDuration } from "../lib/fare";
import { getRoute, reverseGeocode, type PlaceResult, type RouteInfo } from "../lib/geo";
import type { VehicleCategory } from "../types";

type Field = "pickup" | "drop";

export default function Book() {
  const { user, profile } = useAuth();
  const nav = useNavigate();
  const [params] = useSearchParams();
  const gps = useLocation();
  const [cats, setCats] = useState<VehicleCategory[]>([]);
  const [categoryId, setCategoryId] = useState(params.get("category") ?? "");
  const [pickup, setPickup] = useState<PlaceResult | null>(null);
  const [drop, setDrop] = useState<PlaceResult | null>(null);
  const [editing, setEditing] = useState<Field | null>(null);
  const [route, setRoute] = useState<RouteInfo | null>(null);
  const [routeError, setRouteError] = useState("");
  const [routing, setRouting] = useState(false);
  const [goods, setGoods] = useState("");
  const [weight, setWeight] = useState("");
  const [items, setItems] = useState("1");
  const [instructions, setInstructions] = useState("");
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [time, setTime] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.from("vehicle_categories").select("*").eq("active", true).then(({ data }) => {
      const list = (data ?? []) as VehicleCategory[];
      setCats(list);
      if (!categoryId && list.length) setCategoryId(list[0].id);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const category = cats.find((c) => c.id === categoryId);

  useEffect(() => { gps.detect().then((p) => { if (p && inServiceArea(p.lat, p.lng)) { setPickup(p); setEditing("pickup"); } }); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);

  useEffect(() => {
    setRoute(null); setRouteError("");
    if (!pickup || !drop) return;
    let cancelled = false;
    setRouting(true);
    getRoute(pickup, drop).then((r) => !cancelled && setRoute(r)).catch((e) => !cancelled && setRouteError(e.message)).finally(() => !cancelled && setRouting(false));
    return () => { cancelled = true; };
  }, [pickup?.lat, pickup?.lng, drop?.lat, drop?.lng]);

  const onDrag = async (which: Field, pos: { lat: number; lng: number }) => {
    if (!inServiceArea(pos.lat, pos.lng)) { setError("That spot is outside Ernakulam district."); return; }
    setError("");
    try { const address = await reverseGeocode(pos); (which === "pickup" ? setPickup : setDrop)({ ...pos, address }); }
    catch { setError("Could not read the address for that spot."); }
  };

  const fare = useMemo(() => (route && category ? estimateFare(category, route.meters) : null), [route, category]);

  const confirm = async () => {
    setError("");
    if (!user || !profile || !pickup || !drop || !route || fare == null || !category) return;
    if (!goods.trim()) return setError("Please describe the goods.");
    if (!time) return setError("Please choose a pickup time.");
    const w = Number(weight);
    if (!w || w <= 0) return setError("Please enter an approximate weight in kg.");
    if (w > category.capacity_kg) return setError(`${category.name} carries up to ${category.capacity_kg} kg. Choose a larger vehicle.`);
    setSubmitting(true);
    try {
      const { data, error: dbErr } = await supabase.from("bookings").insert({
        customer_id: user.id,
        category_id: category.id,
        pickup_address: pickup.address, pickup_lat: pickup.lat, pickup_lng: pickup.lng,
        drop_address: drop.address, drop_lat: drop.lat, drop_lng: drop.lng,
        distance_meters: route.meters, duration_seconds: route.seconds, estimated_fare: fare,
        goods_description: goods.trim(), weight_kg: w, item_count: Number(items) || 1, instructions: instructions.trim(),
        scheduled_for: `${date}T${time}`,
        // Left blank on purpose: the database fills this in itself, inside
        // accept_booking(), the instant (and only once) a driver is actually
        // assigned — so a driver browsing open requests before accepting one
        // can never read a customer's phone number from this row.
        customer_phone: "",
        status: "searching",
      }).select().single();
      if (dbErr) throw dbErr;
      nav(`/track/${data.id}`);
    } catch (e: any) { setError("Could not create the booking: " + e.message); setSubmitting(false); }
  };

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <div className="space-y-4">
        <h1 className="font-display text-2xl font-extrabold">Book a vehicle</h1>
        <div className="flex gap-2 overflow-x-auto pb-1">
          {cats.map((c) => (
            <button key={c.id} onClick={() => setCategoryId(c.id)} className={`card shrink-0 px-3 py-2 text-left text-sm ${c.id === categoryId ? "ring-2 ring-brand-500" : ""}`}>
              <div className="text-xl">{c.emoji}</div>
              <div className="font-semibold">{c.name}</div>
              <div className="muted text-xs">from {formatINR(c.base_fare)}</div>
            </button>
          ))}
        </div>
        <div className="card space-y-3 p-4">
          <PlaceInput label="Pickup location" placeholder="Enter pickup address" accent="#16a34a" value={pickup}
            onSelect={(p) => { setPickup(p); setEditing("pickup"); }}
            onUseCurrent={async () => { const p = await gps.detect(); if (p && inServiceArea(p.lat, p.lng)) { setPickup(p); setEditing("pickup"); } }} />
          <PlaceInput label="Drop location" placeholder="Enter destination" accent="#dc2626" value={drop} onSelect={(p) => { setDrop(p); setEditing("drop"); }} />
          {gps.error && <p className="text-xs text-amber-600">{gps.error}</p>}
          {editing && (
            <div className="flex items-center justify-between gap-3 rounded-xl bg-brand-500/10 p-3 text-sm">
              <span>Drag the {editing === "pickup" ? "green" : "red"} pin to fine-tune the exact spot.</span>
              <button className="btn-primary shrink-0 !py-2" onClick={() => setEditing(null)}>CONFIRM LOCATION</button>
            </div>
          )}
        </div>
        {(routing || route || routeError) && (
          <div className="card p-4">
            {routing && <div className="flex items-center gap-2 text-sm"><Spinner size={14} /> Calculating route…</div>}
            {routeError && <p className="text-sm text-red-500">{routeError}</p>}
            {route && fare != null && category && (
              <>
                <div className="flex items-end justify-between">
                  <div><div className="text-sm font-semibold">{(route.meters / 1000).toFixed(1)} km · {formatDuration(route.seconds)}</div><div className="muted text-xs">Real road distance and drive time (OSRM)</div></div>
                  <div className="text-right"><div className="font-display text-2xl font-extrabold text-brand-500">{formatINR(fare)}</div><div className="muted text-xs">estimated · {category.name}</div></div>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 text-xs sm:grid-cols-3">
                  {cats.map((c) => (
                    <button key={c.id} onClick={() => setCategoryId(c.id)} className={`rounded-lg px-2 py-1.5 text-left ${c.id === categoryId ? "bg-brand-500 text-white" : ""}`} style={c.id === categoryId ? undefined : { background: "var(--surface-2)" }}>
                      {c.emoji} {formatINR(estimateFare(c, route.meters))}
                    </button>
                  ))}
                </div>
              </>
            )}
          </div>
        )}
        {route && category && (
          <div className="card space-y-3 p-4">
            <div className="text-sm font-semibold">Goods details</div>
            <textarea className="input" rows={2} placeholder="What are you sending?" value={goods} onChange={(e) => setGoods(e.target.value)} />
            <div className="grid grid-cols-2 gap-3"><input className="input" inputMode="decimal" placeholder="Approx. weight (kg)" value={weight} onChange={(e) => setWeight(e.target.value)} /><input className="input" inputMode="numeric" placeholder="Number of items" value={items} onChange={(e) => setItems(e.target.value)} /></div>
            <textarea className="input" rows={2} placeholder="Special handling instructions (optional)" value={instructions} onChange={(e) => setInstructions(e.target.value)} />
            <div className="grid grid-cols-2 gap-3"><input className="input" type="date" min={new Date().toISOString().slice(0, 10)} value={date} onChange={(e) => setDate(e.target.value)} /><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></div>
            {error && <p className="text-sm text-red-500">{error}</p>}
            <button className="btn-primary w-full" onClick={confirm} disabled={submitting}>{submitting ? <Spinner /> : `Confirm booking · ${fare != null ? formatINR(fare) : ""}`}</button>
            <p className="muted text-xs">The booking is saved to the database now and offered to real approved drivers in this category. Nobody is assigned until an actual driver accepts it.</p>
          </div>
        )}
        {!route && error && <p className="text-sm text-red-500">{error}</p>}
      </div>
      <div className="lg:sticky lg:top-6 lg:h-[calc(100vh-3rem)]">
        <MapView className="h-[420px] lg:h-full" pickup={pickup} drop={drop} me={gps.me} routeCoords={route?.coords ?? null}
          draggable={editing} onDragEnd={onDrag} focus={gps.me && !pickup && !drop ? gps.me : null}
          onLocateMe={async () => { const p = await gps.detect(); if (p && !pickup && inServiceArea(p.lat, p.lng)) setPickup(p); }} />
      </div>
    </div>
  );
}
