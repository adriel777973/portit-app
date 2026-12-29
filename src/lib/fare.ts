import type { VehicleCategory } from "../types";

/** Fare estimate from a REAL routed distance (metres) returned by OSRM. */
export function estimateFare(cat: VehicleCategory, distanceMeters: number): number {
  const km = distanceMeters / 1000;
  const extra = Math.max(0, km - cat.base_km);
  return Math.round(cat.base_fare + extra * cat.per_km);
}
export const formatINR = (n: number) =>
  new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(n);
export const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
  const R = 6371, t = (x: number) => (x * Math.PI) / 180;
  const dA = t(b.lat - a.lat), dO = t(b.lng - a.lng);
  const h = Math.sin(dA / 2) ** 2 + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dO / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
};
export const formatDuration = (s: number) => {
  const m = Math.max(1, Math.round(s / 60));
  return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h ${m % 60} min`;
};
