import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import type { Session, User } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import type { Profile } from "../types";
import { useTheme } from "./ThemeContext";

interface AuthCtx {
  session: Session | null;
  user: User | null;
  profile: Profile | null;
  loading: boolean;
  profileError: string | null;
  signInWithGoogle: () => Promise<void>;
  sendOtp: (phone: string) => Promise<void>;
  verifyOtp: (phone: string, token: string) => Promise<void>;
  signOut: () => Promise<void>;
  saveProfile: (patch: Partial<Profile>) => Promise<void>;
  refreshProfile: () => Promise<void>;
}

const Ctx = createContext<AuthCtx>(null as any);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);
  const [profileError, setProfileError] = useState<string | null>(null);
  const { setPref } = useTheme();

  async function loadProfile(uid: string) {
    // The handle_new_user() database trigger creates this row the instant
    // auth.users gets a new row (Google sign-in or phone verification), so
    // we just read it — we never insert it from the client.
    const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
    if (error) { setProfileError(error.message); setProfile(null); return; }
    if (!data) {
      // Trigger hasn't committed yet (can lag a few hundred ms right after sign-up); retry once.
      await new Promise((r) => setTimeout(r, 800));
      const retry = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
      if (retry.error || !retry.data) { setProfileError(retry.error?.message ?? "Your profile has not been created yet. Please refresh."); return; }
      setProfile(retry.data as Profile);
    } else {
      setProfile(data as Profile);
    }
    const loaded = (data ?? null) as Profile | null;
    if (loaded?.settings?.theme) setPref(loaded.settings.theme);
  }

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data }) => {
      if (!active) return;
      setSession(data.session);
      if (data.session) loadProfile(data.session.user.id).finally(() => setLoading(false));
      else setLoading(false);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
      setProfileError(null);
      if (s) { setLoading(true); loadProfile(s.user.id).finally(() => setLoading(false)); }
      else { setProfile(null); setLoading(false); }
    });
    return () => { active = false; sub.subscription.unsubscribe(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const signInWithGoogle = async () => {
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: { redirectTo: window.location.origin },
    });
    if (error) throw error;
    // Browser is redirected to Google; execution resumes on callback via onAuthStateChange.
  };

  const sendOtp = async (phone: string) => {
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) throw error;
  };
  const verifyOtp = async (phone: string, token: string) => {
    const { error } = await supabase.auth.verifyOtp({ phone, token, type: "sms" });
    if (error) throw error;
  };
  const signOut = () => supabase.auth.signOut().then(() => undefined);

  const saveProfile = async (patch: Partial<Profile>) => {
    if (!session) throw new Error("Not signed in");
    const { data, error } = await supabase.from("profiles").update(patch).eq("id", session.user.id).select().single();
    if (error) throw error;
    setProfile(data as Profile);
  };
  const refreshProfile = async () => { if (session) await loadProfile(session.user.id); };

  return (
    <Ctx.Provider value={{ session, user: session?.user ?? null, profile, loading, profileError, signInWithGoogle, sendOtp, verifyOtp, signOut, saveProfile, refreshProfile }}>
      {children}
    </Ctx.Provider>
  );
}
export const useAuth = () => useContext(Ctx);
