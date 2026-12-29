import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

export const supabaseConfigured = Boolean(url && key);
console.log("Supabase key loaded:", Boolean(key));

// A placeholder client when not configured, so the rest of the app can import
// `supabase` unconditionally; every call will simply fail and the UI shows
// the "not configured" screen first anyway (see App.tsx).
export const supabase = createClient(
  url || "https://placeholder.supabase.co",
  key || "placeholder-anon-key",
  { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } }
);
