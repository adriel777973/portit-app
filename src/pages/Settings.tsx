import { useAuth } from "../context/AuthContext";
import { useTheme } from "../context/ThemeContext";
import type { ThemePref } from "../types";

const THEMES: { id: ThemePref; label: string }[] = [{ id: "light", label: "Light" }, { id: "dark", label: "Dark" }, { id: "system", label: "System default" }];

export default function Settings() {
  const { profile, saveProfile } = useAuth();
  const { pref, setPref } = useTheme();
  if (!profile) return null;
  const setTheme = async (t: ThemePref) => { setPref(t); await saveProfile({ settings: { ...profile.settings, theme: t } }); };
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="font-display text-2xl font-extrabold">Settings</h1>
      <section className="card p-5">
        <h2 className="mb-3 font-semibold">Appearance</h2>
        <div className="grid grid-cols-3 gap-2">{THEMES.map((t) => <button key={t.id} className={`btn-ghost ${pref === t.id ? "!bg-brand-500 !text-white" : ""}`} onClick={() => setTheme(t.id)}>{t.label}</button>)}</div>
      </section>
      <section className="card space-y-3 p-5">
        <h2 className="font-semibold">Preferences</h2>
        <label className="flex items-center justify-between text-sm">
          Notifications
          <input type="checkbox" checked={profile.settings.notifications} onChange={(e) => saveProfile({ settings: { ...profile.settings, notifications: e.target.checked } })} />
        </label>
      </section>
      <section className="card p-5 text-sm">
        <h2 className="mb-2 font-semibold">Privacy and support</h2>
        <p className="muted">Privacy Policy, Terms and Conditions, and account deletion will be added with the support module.</p>
      </section>
    </div>
  );
}
