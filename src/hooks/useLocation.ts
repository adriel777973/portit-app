import { useCallback, useState } from "react";
import { getCurrentPosition, reverseGeocode, type LatLng, type PlaceResult } from "../lib/geo";
import { inServiceArea } from "../lib/constants";

export function useLocation() {
  const [me, setMe] = useState<LatLng | null>(null);
  const [place, setPlace] = useState<PlaceResult | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const detect = useCallback(async (): Promise<PlaceResult | null> => {
    setLoading(true); setError("");
    try {
      const pos = await getCurrentPosition();
      setMe(pos);
      const address = await reverseGeocode(pos);
      const result = { ...pos, address };
      setPlace(result);
      if (!inServiceArea(pos.lat, pos.lng)) setError("You appear to be outside Ernakulam district, where TOWNER currently operates.");
      return result;
    } catch (e: any) { setError(e.message || "Could not detect your location."); return null; }
    finally { setLoading(false); }
  }, []);

  return { me, place, loading, error, detect };
}
