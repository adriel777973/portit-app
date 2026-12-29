import { useEffect, useRef, useState } from "react";
import { LocateFixed, MapPin } from "lucide-react";
import { searchAddress, type PlaceResult } from "../lib/geo";
import { inServiceArea } from "../lib/constants";
import { Spinner } from "./Loader";

interface Props {
  label: string;
  placeholder: string;
  value: PlaceResult | null;
  onSelect: (p: PlaceResult) => void;
  onUseCurrent?: () => void;
  accent: string;
}

export default function PlaceInput({ label, placeholder, value, onSelect, onUseCurrent, accent }: Props) {
  const [text, setText] = useState(value?.address ?? "");
  const [items, setItems] = useState<PlaceResult[]>([]);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const timer = useRef<number>();
  const ctrl = useRef<AbortController | null>(null);

  useEffect(() => { if (value) setText(value.address); }, [value?.address]);

  const onType = (v: string) => {
    setText(v); setError("");
    window.clearTimeout(timer.current);
    if (v.trim().length < 3) { setItems([]); return; }
    // Nominatim's usage policy caps free use at roughly one request per second.
    timer.current = window.setTimeout(async () => {
      ctrl.current?.abort(); ctrl.current = new AbortController();
      setBusy(true);
      try { setItems(await searchAddress(v, ctrl.current.signal)); setOpen(true); }
      catch (e: any) { if (e.name !== "AbortError") setError(e.message); }
      finally { setBusy(false); }
    }, 500);
  };

  const pick = (p: PlaceResult) => {
    setOpen(false);
    if (!inServiceArea(p.lat, p.lng)) { setError("PORTit currently serves Ernakulam district only."); return; }
    setText(p.address);
    onSelect(p);
  };

  return (
    <div className="relative">
      <label className="muted mb-1 block text-xs font-semibold uppercase tracking-wide">{label}</label>
      <div className="relative">
        <MapPin size={18} className="absolute left-3 top-1/2 -translate-y-1/2" style={{ color: accent }} />
        <input className="input pl-10 pr-20" placeholder={placeholder} value={text} onChange={(e) => onType(e.target.value)} onFocus={() => items.length && setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} />
        <div className="absolute right-3 top-1/2 flex -translate-y-1/2 items-center gap-2">
          {busy && <Spinner size={14} />}
          {onUseCurrent && <button type="button" title="Use my current location" onClick={onUseCurrent} className="text-brand-500"><LocateFixed size={18} /></button>}
        </div>
      </div>
      {error && <p className="mt-1 text-xs text-red-500">{error}</p>}
      {open && items.length > 0 && (
        <ul className="card absolute z-30 mt-1 max-h-64 w-full overflow-auto p-1">
          {items.map((p, i) => (
            <li key={i}>
              <button type="button" className="w-full rounded-lg px-3 py-2 text-left hover:bg-black/5" onMouseDown={() => pick(p)}>
                <div className="text-sm font-medium">{p.address}</div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
