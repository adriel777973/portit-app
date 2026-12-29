// Approximate bounding box of Ernakulam district, Kerala. Verify against
// official boundaries before launch; used to restrict map panning and
// Nominatim search, not to validate anything server-side.
export const ERNAKULAM_BOUNDS: [[number, number], [number, number]] = [
  [9.72, 76.17],
  [10.26, 77.0],
];
export const ERNAKULAM_CENTER: [number, number] = [9.9816, 76.2999];

export function inServiceArea(lat: number, lng: number): boolean {
  const [[s, w], [n, e]] = ERNAKULAM_BOUNDS;
  return lat >= s && lat <= n && lng >= w && lng <= e;
}

export const DISTRICT_TOWNS: { name: string; lat: number; lng: number }[] = [
  { name: "Ernakulam", lat: 9.9816, lng: 76.2999 },
  { name: "Kochi", lat: 9.9312, lng: 76.2673 },
  { name: "Kakkanad", lat: 10.0159, lng: 76.3419 },
  { name: "Aluva", lat: 10.1004, lng: 76.357 },
  { name: "Angamaly", lat: 10.1964, lng: 76.386 },
  { name: "Perumbavoor", lat: 10.113, lng: 76.477 },
  { name: "Muvattupuzha", lat: 9.9894, lng: 76.579 },
  { name: "Kothamangalam", lat: 10.06, lng: 76.635 },
  { name: "North Paravur", lat: 10.14, lng: 76.223 },
  { name: "Kalamassery", lat: 10.053, lng: 76.32 },
  { name: "Thrippunithura", lat: 9.943, lng: 76.348 },
  { name: "Edappally", lat: 10.0261, lng: 76.3081 },
  { name: "Vyttila", lat: 9.968, lng: 76.319 },
  { name: "Fort Kochi", lat: 9.9658, lng: 76.2424 },
  { name: "Mattancherry", lat: 9.958, lng: 76.259 },
];

export const NEARBY_KM = 15; // drivers only see open requests whose pickup is within this distance
export const STATUS_LABEL: Record<string, string> = {
  searching: "Searching for Driver",
  assigned: "Driver Assigned",
  arriving: "Driver Arriving",
  arrived: "Driver Arrived",
  picked_up: "Goods Picked Up",
  started: "Trip Started",
  completed: "Trip Completed",
  cancelled: "Booking Cancelled",
};
export const FLOW = ["searching", "assigned", "arriving", "arrived", "picked_up", "started", "completed"] as const;
export const isPast = (status: string) => status === "completed" || status === "cancelled";
