import { useEffect, useRef, useState } from "react";
import { supabase } from "../lib/supabase";
import type { LatLng } from "../lib/geo";

/** While `enabled`, watches the device's real GPS and upserts it into
 *  driver_locations every few seconds. Never invents a position: if the
 *  browser denies permission, `error` is set and nothing is written. */
export function useDriverLocationSharing(driverId: string | undefined, enabled: boolean) {
  const [pos, setPos] = useState<LatLng | null>(null);
  const [error, setError] = useState<string | null>(null);
  const watchId = useRef<number | null>(null);
  const lastPush = useRef(0);

  useEffect(() => {
    if (!enabled || !driverId) {
      if (watchId.current != null) { navigator.geolocation.clearWatch(watchId.current); watchId.current = null; }
      return;
    }
    if (!navigator.geolocation) { setError("This device does not support location sharing."); return; }
    watchId.current = navigator.geolocation.watchPosition(
      async (p) => {
        const next = { lat: p.coords.latitude, lng: p.coords.longitude };
        setPos(next); setError(null);
        const now = Date.now();
        if (now - lastPush.current < 4000) return; // avoid hammering the database
        lastPush.current = now;
        const { error: dbErr } = await supabase.from("driver_locations").upsert(
          { driver_id: driverId, lat: next.lat, lng: next.lng, heading: p.coords.heading, updated_at: new Date().toISOString() },
          { onConflict: "driver_id" }
        );
        if (dbErr) setError("Could not share your location: " + dbErr.message);
      },
      (err) => setError(err.code === 1 ? "Location permission denied. Allow location to receive bookings." : "Could not get your location."),
      { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
    );
    return () => { if (watchId.current != null) navigator.geolocation.clearWatch(watchId.current); watchId.current = null; };
  }, [enabled, driverId]);

  return { pos, error };
}
