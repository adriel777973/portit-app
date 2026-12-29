import { ERNAKULAM_BOUNDS } from "./constants";

export interface LatLng { lat: number; lng: number }
export interface PlaceResult extends LatLng { address: string }

/** Nominatim address search (OpenStreetMap), restricted to the district viewbox.
 *  Free, rate-limited to ~1 request/second — callers must debounce. */
export async function searchAddress(q: string, signal?: AbortSignal): Promise<PlaceResult[]> {
  const [[s, w], [n, e]] = ERNAKULAM_BOUNDS;
  const url =
    "https://nominatim.openstreetmap.org/search?format=jsonv2&limit=6&countrycodes=in&bounded=1" +
    `&viewbox=${w},${n},${e},${s}&q=${encodeURIComponent(q)}`;
  const r = await fetch(url, { signal, headers: { Accept: "application/json" } });
  if (!r.ok) throw new Error("Address search is unavailable right now.");
  const j = await r.json();
  return (j as any[]).map((x) => ({ lat: +x.lat, lng: +x.lon, address: x.display_name as string }));
}

export async function reverseGeocode(p: LatLng): Promise<string> {
  const r = await fetch(`https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${p.lat}&lon=${p.lng}`);
  if (!r.ok) throw new Error("Could not read the address for this location.");
  const j = await r.json();
  if (!j.display_name) throw new Error("No address found here.");
  return j.display_name as string;
}

export interface RouteInfo { meters: number; seconds: number; coords: LatLng[] }

/** OSRM's free public demo router. Fine for development and light traffic;
 *  self-host OSRM or use a paid routing API before relying on this at scale. */
export async function getRoute(a: LatLng, b: LatLng): Promise<RouteInfo> {
  const url = `https://router.project-osrm.org/route/v1/driving/${a.lng},${a.lat};${b.lng},${b.lat}?overview=full&geometries=geojson`;
  const r = await fetch(url);
  if (!r.ok) throw new Error("The routing service is unavailable right now.");
  const j = await r.json();
  if (j.code !== "Ok" || !j.routes?.length) throw new Error("No drivable route was found between these points.");
  const rt = j.routes[0];
  return {
    meters: rt.distance,
    seconds: rt.duration,
    coords: rt.geometry.coordinates.map((c: [number, number]) => ({ lat: c[1], lng: c[0] })),
  };
}

export function getCurrentPosition(): Promise<LatLng> {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation) return reject(new Error("This device does not support location services."));
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? "Location permission denied. You can still search for an address."
              : "Could not determine your location."
          )
        ),
      { enableHighAccuracy: true, timeout: 12000 }
    );
  });
}
