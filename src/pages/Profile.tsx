import { useState } from "react";
import { useAuth } from "../context/AuthContext";
import { Spinner } from "../components/Loader";

export default function Profile() {
  const { profile, saveProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [address, setAddress] = useState(profile?.address ?? "");
  const [language, setLanguage] = useState(profile?.language ?? "en");
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState("");
  if (!profile) return null;

  const save = async () => {
    setBusy(true); setMsg("");
    try { await saveProfile({ full_name: fullName.trim(), email: email.trim(), phone: phone.trim(), address: address.trim(), language }); setMsg("Saved."); }
    catch (e: any) { setMsg(e.message || "Could not save."); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="font-display text-2xl font-extrabold">My profile</h1>
      <div className="flex items-center gap-4">
        {profile.avatar_url ? <img src={profile.avatar_url} alt="" className="h-16 w-16 rounded-full object-cover" referrerPolicy="no-referrer" /> : <div className="flex h-16 w-16 items-center justify-center rounded-full bg-brand-500 text-2xl font-bold text-white">{(profile.full_name?.[0] || "T").toUpperCase()}</div>}
        <div className="muted text-sm capitalize">{profile.account_type} account</div>
      </div>
      <div className="card space-y-3 p-5">
        <input className="input" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
        <input className="input" placeholder="Email" value={email} onChange={(e) => setEmail(e.target.value)} />
        <input className="input" placeholder="Phone" value={phone} onChange={(e) => setPhone(e.target.value)} />
        <textarea className="input" rows={2} placeholder="Residential address" value={address} onChange={(e) => setAddress(e.target.value)} />
        <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
          <option value="en">English</option><option value="ml">മലയാളം</option><option value="hi">हिन्दी</option>
        </select>
        <button className="btn-primary w-full" onClick={save} disabled={busy}>{busy ? <Spinner /> : "Save changes"}</button>
        {msg && <p className="muted text-sm">{msg}</p>}
      </div>
    </div>
  );
}
