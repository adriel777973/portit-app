import { useEffect, useRef, useState } from "react";
import L from "leaflet";
import { Plus, Minus, Layers, Crosshair } from "lucide-react";
import { ERNAKULAM_BOUNDS, ERNAKULAM_CENTER } from "../lib/constants";
import type { LatLng } from "../lib/geo";

const pinIcon = (color: string, label: string) =>
  L.divIcon({
    className: "",
    html: `<div style="background:${color};color:#fff;width:32px;height:32px;border-radius:50% 50% 50% 0;transform:rotate(-45deg);display:flex;align-items:center;justify-content:center;box-shadow:0 4px 10px rgba(0,0,0,.35)"><span style="transform:rotate(45deg);font-weight:800;font-size:13px">${label}</span></div>`,
    iconSize: [32, 32],
    iconAnchor: [16, 32],
  });
const vehIcon = (emoji: string) =>
  L.divIcon({
    className: "",
    html: `<div style="font-size:22px;background:var(--surface);border:2px solid #f97316;border-radius:50%;width:38px;height:38px;display:flex;align-items:center;justify-content:center;box-shadow:0 4px 12px rgba(0,0,0,.3)">${emoji}</div>`,
    iconSize: [38, 38],
    iconAnchor: [19, 19],
  });

interface Props {
  pickup?: LatLng | null;
  drop?: LatLng | null;
  me?: LatLng | null;
  vehicle?: { pos: LatLng; emoji: string } | null;
  routeCoords?: LatLng[] | null;
  draggable?: "pickup" | "drop" | null;
  onDragEnd?: (which: "pickup" | "drop", pos: LatLng) => void;
  onLocateMe?: () => void;
  focus?: LatLng | null;
  className?: string;
}

export default function MapView({ pickup, drop, me, vehicle, routeCoords, draggable, onDragEnd, onLocateMe, focus, className = "" }: Props) {
  const el = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map | null>(null);
  const markers = useRef<{ pickup?: L.Marker; drop?: L.Marker; me?: L.CircleMarker; vehicle?: L.Marker }>({});
  const line = useRef<L.Polyline | null>(null);
  const [satellite, setSatellite] = useState(false);
  const baseLayer = useRef<L.TileLayer | null>(null);
  const satLayer = useRef<L.TileLayer | null>(null);
  const dragCb = useRef(onDragEnd);
  dragCb.current = onDragEnd;

  useEffect(() => {
    if (!el.current || map.current) return;
    const m = L.map(el.current, {
      zoomControl: false,
      minZoom: 9,
      maxBounds: [[ERNAKULAM_BOUNDS[0][0] - 0.15, ERNAKULAM_BOUNDS[0][1] - 0.15], [ERNAKULAM_BOUNDS[1][0] + 0.15, ERNAKULAM_BOUNDS[1][1] + 0.15]],
    }).setView(ERNAKULAM_CENTER, 11);
    baseLayer.current = L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", { maxZoom: 19, attribution: "© OpenStreetMap contributors" }).addTo(m);
    satLayer.current = L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}", { maxZoom: 19, attribution: "Imagery © Esri" });
    L.rectangle(ERNAKULAM_BOUNDS, { color: "#f97316", weight: 1.5, dashArray: "6 6", fill: false, interactive: false }).addTo(m);
    map.current = m;
    setTimeout(() => m.invalidateSize(), 50);
    return () => { m.remove(); map.current = null; };
  }, []);

  useEffect(() => {
    const m = map.current; if (!m) return;
    if (satellite) { satLayer.current?.addTo(m); baseLayer.current?.remove(); } else { baseLayer.current?.addTo(m); satLayer.current?.remove(); }
  }, [satellite]);

  const syncMarker = (key: "pickup" | "drop", pos: LatLng | null | undefined, color: string, label: string) => {
    const m = map.current; if (!m) return;
    const existing = markers.current[key];
    if (!pos) { existing?.remove(); markers.current[key] = undefined; return; }
    if (existing) { existing.setLatLng([pos.lat, pos.lng]); existing.dragging?.[draggable === key ? "enable" : "disable"](); return; }
    const mk = L.marker([pos.lat, pos.lng], { icon: pinIcon(color, label), draggable: draggable === key }).addTo(m);
    mk.on("dragend", () => { const ll = mk.getLatLng(); dragCb.current?.(key, { lat: ll.lat, lng: ll.lng }); });
    markers.current[key] = mk;
  };

  useEffect(() => {
    syncMarker("pickup", pickup, "#16a34a", "A");
    syncMarker("drop", drop, "#dc2626", "B");
    const m = map.current;
    if (me && m) { markers.current.me?.remove(); markers.current.me = L.circleMarker([me.lat, me.lng], { radius: 8, color: "#fff", weight: 3, fillColor: "#2563eb", fillOpacity: 1 }).addTo(m); }
    if (vehicle && m) {
      if (markers.current.vehicle) markers.current.vehicle.setLatLng([vehicle.pos.lat, vehicle.pos.lng]);
      else markers.current.vehicle = L.marker([vehicle.pos.lat, vehicle.pos.lng], { icon: vehIcon(vehicle.emoji) }).addTo(m);
    } else if (markers.current.vehicle) { markers.current.vehicle.remove(); markers.current.vehicle = undefined; }

    if (routeCoords?.length) {
      line.current?.remove();
      line.current = L.polyline(routeCoords.map((c) => [c.lat, c.lng]), { color: "#f97316", weight: 6, opacity: 0.9 }).addTo(m!);
      if (!focus) m?.fitBounds(line.current.getBounds(), { padding: [50, 50] });
    } else {
      line.current?.remove(); line.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pickup?.lat, pickup?.lng, drop?.lat, drop?.lng, me?.lat, me?.lng, vehicle?.pos.lat, vehicle?.pos.lng, routeCoords, draggable]);

  useEffect(() => { if (focus) map.current?.setView([focus.lat, focus.lng], 15); }, [focus?.lat, focus?.lng]);

  return (
    <div className={`relative overflow-hidden rounded-2xl ${className}`} style={{ border: "1px solid var(--border)" }}>
      <div ref={el} className="h-full w-full" />
      <div className="absolute right-3 top-3 flex flex-col gap-2">
        {[
          ["Zoom in", <Plus size={18} key="i" />, () => map.current?.zoomIn()],
          ["Zoom out", <Minus size={18} key="o" />, () => map.current?.zoomOut()],
          ["Toggle satellite", <Layers size={18} key="l" />, () => setSatellite((s) => !s)],
          ...(onLocateMe ? ([["My location", <Crosshair size={18} key="c" />, onLocateMe]] as const) : []),
        ].map(([label, icon, fn]: any) => (
          <button key={label} aria-label={label} title={label} onClick={fn} className="flex h-10 w-10 items-center justify-center rounded-xl shadow-card" style={{ background: "var(--surface)", color: "var(--text)", border: "1px solid var(--border)" }}>
            {icon}
          </button>
        ))}
      </div>
    </div>
  );
}
