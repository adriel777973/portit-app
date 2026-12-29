import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import MapView from "../components/MapView";
import { useLocation } from "../hooks/useLocation";
import { DISTRICT_TOWNS, STATUS_LABEL, isPast } from "../lib/constants";
import { formatINR } from "../lib/fare";
import type { Booking, VehicleCategory } from "../types";
import type { LatLng } from "../lib/geo";

const greeting = () => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; };

export default function Home() {
  const { user, profile } = useAuth();
  const gps = useLocation();
  const [focus, setFocus] = useState<LatLng | null>(null);
  const [recent, setRecent] = useState<Booking[]>([]);
  const [cats, setCats] = useState<VehicleCategory[]>([]);

  useEffect(() => { gps.detect(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  useEffect(() => { supabase.from("vehicle_categories").select("*").eq("active", true).then(({ data }) => setCats((data ?? []) as VehicleCategory[])); }, []);
  useEffect(() => {
    if (!user) return;
    const load = () => supabase.from("bookings").select("*").eq("customer_id", user.id).order("created_at", { ascending: false }).limit(5).then(({ data }) => setRecent((data ?? []) as Booking[]));
    load();
    const ch = supabase.channel("home-bookings").on("postgres_changes", { event: "*", schema: "public", table: "bookings", filter: `customer_id=eq.${user.id}` }, load).subscribe();
    return () => { supabase.removeChannel(ch); };
  }, [user?.id]);

  const first = (profile?.full_name || "there").split(" ")[0];
  const active = recent.find((b) => !isPast(b.status));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl font-extrabold">{greeting()}, {first}</h1>
        <p className="muted mt-1 text-sm">{gps.place ? `📍 ${gps.place.address}` : gps.loading ? "Detecting your location…" : gps.error || "Where should we pick up from?"}</p>
      </div>
      <Link to="/book" className="card block p-4 transition hover:shadow-lg">
        <div className="muted text-sm">Where are we moving things?</div>
        <div className="mt-1 font-semibold text-brand-500">Search pickup and destination →</div>
      </Link>
      {active && (
        <Link to={`/track/${active.id}`} className="card block p-4" style={{ background: "rgba(34,197,94,.08)" }}>
          <b>{STATUS_LABEL[active.status]}</b>
          <div className="muted text-sm">{active.pickup_address.split(",")[0]} → {active.drop_address.split(",")[0]} · tap to track</div>
        </Link>
      )}
      <div>
        <MapView className="h-72" me={gps.me} focus={focus ?? gps.me} onLocateMe={gps.detect} />
        <div className="mt-3 flex gap-2 overflow-x-auto pb-1">
          {DISTRICT_TOWNS.map((t) => (
            <button key={t.name} className="btn-ghost shrink-0 !px-3 !py-1.5 text-xs" onClick={() => setFocus({ lat: t.lat, lng: t.lng })}>{t.name}</button>
          ))}
        </div>
      </div>
      <section>
        <h2 className="mb-3 font-display text-lg font-bold">Choose a vehicle</h2>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-5">
          {cats.map((c) => (
            <Link key={c.id} to={`/book?category=${c.id}`} className="card p-3 transition hover:-translate-y-0.5">
              <div className="text-3xl">{c.emoji}</div>
              <div className="mt-2 text-sm font-semibold leading-tight">{c.name}</div>
              <div className="muted mt-0.5 text-xs">{c.description}</div>
              <div className="mt-2 text-xs font-semibold text-brand-500">from {formatINR(c.base_fare)}</div>
            </Link>
          ))}
          {!cats.length && <p className="muted text-sm col-span-full">No vehicle categories found — run supabase/03_seed.sql.</p>}
        </div>
      </section>
      <section className="grid gap-4 md:grid-cols-2">
        <div className="card p-4">
          <div className="flex items-center justify-between"><h2 className="font-display font-bold">Recent bookings</h2><Link to="/bookings" className="text-sm text-brand-500">View all</Link></div>
          {recent.length === 0 ? <p className="muted mt-3 text-sm">No bookings yet. Your first one earns bonus points.</p> : (
            <ul className="mt-3 space-y-3">
              {recent.slice(0, 3).map((b) => (
                <li key={b.id} className="text-sm">
                  <div className="font-medium">{b.pickup_address.split(",")[0]} → {b.drop_address.split(",")[0]}</div>
                  <div className="muted text-xs">{STATUS_LABEL[b.status]} · {formatINR(b.estimated_fare)}</div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <Link to="/rewards" className="card p-4">
          <h2 className="font-display font-bold">TOWNER Rewards</h2>
          <div className="mt-2 font-display text-4xl font-extrabold text-brand-500">{profile?.loyalty_points ?? 0}</div>
          <div className="muted text-xs">points available</div>
        </Link>
      </section>
    </div>
  );
}
