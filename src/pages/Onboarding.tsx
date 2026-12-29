import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { Logo } from "../components/Logo";
import { Spinner } from "../components/Loader";
import type { AccountType, VehicleCategory } from "../types";

export default function Onboarding() {
  const { profile, saveProfile, refreshProfile } = useAuth();
  const [type, setType] = useState<AccountType | null>(null);
  const [cats, setCats] = useState<VehicleCategory[]>([]);
  const [fullName, setFullName] = useState(profile?.full_name ?? "");
  const [email, setEmail] = useState(profile?.email ?? "");
  const [phone, setPhone] = useState(profile?.phone ?? "");
  const [address, setAddress] = useState("");
  const [language, setLanguage] = useState("en");
  const [licenceNumber, setLicenceNumber] = useState("");
  const [licenceExpiry, setLicenceExpiry] = useState("");
  const [vehicleRegNumber, setVehicleRegNumber] = useState("");
  const [vehicleCategory, setVehicleCategory] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    supabase.from("vehicle_categories").select("*").eq("active", true).then(({ data }) => {
      setCats((data ?? []) as VehicleCategory[]);
      if (data?.length) setVehicleCategory(data[0].id);
    });
  }, []);

  const submit = async () => {
    setError("");
    if (!type) return;
    if (fullName.trim().length < 2) return setError("Please enter your full name.");
    if (!phone.trim()) return setError("Please enter a phone number.");
    setBusy(true);
    try {
      await saveProfile({ account_type: type, full_name: fullName.trim(), email: email.trim(), phone: phone.trim(), address: address.trim(), language });
      if (type === "driver") {
        if (!licenceNumber.trim() || !licenceExpiry) throw new Error("Driving licence details are required.");
        if (!vehicleRegNumber.trim()) throw new Error("Vehicle registration number is required.");
        const { error: dErr } = await supabase.from("driver_details").insert({
          id: profile!.id,
          licence_number: licenceNumber.trim(),
          licence_expiry: licenceExpiry,
          vehicle_reg_number: vehicleRegNumber.trim().toUpperCase(),
          vehicle_category: vehicleCategory,
          status: "pending",
          online: false,
        });
        if (dErr) throw dErr;
      }
      await refreshProfile();
    } catch (e: any) {
      setError(e.message ?? "Could not save your profile.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="mx-auto max-w-lg px-6 py-10">
      <Logo />
      <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="font-display mt-8 text-3xl font-extrabold">Welcome to TOWNER</h1>
        <p className="muted mt-1">How will you use TOWNER?</p>
        <div className="mt-5 grid grid-cols-2 gap-3">
          {([["customer", "🙋", "Customer", "Book vehicles and deliveries"], ["driver", "🧑‍✈️", "Driver / Partner", "Earn by delivering"]] as const).map(([id, icon, title, sub]) => (
            <button key={id} onClick={() => setType(id)} className={`card p-4 text-left transition ${type === id ? "ring-2 ring-brand-500" : ""}`}>
              <div className="text-3xl">{icon}</div>
              <div className="mt-2 font-semibold">{title}</div>
              <div className="muted text-xs">{sub}</div>
            </button>
          ))}
        </div>
        {type && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="card mt-6 space-y-3 p-5">
            <input className="input" placeholder="Full name" value={fullName} onChange={(e) => setFullName(e.target.value)} />
            <input className="input" placeholder="Email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} />
            <input className="input" placeholder="Phone number" value={phone} onChange={(e) => setPhone(e.target.value)} />
            <textarea className="input" rows={2} placeholder="Residential address" value={address} onChange={(e) => setAddress(e.target.value)} />
            <select className="input" value={language} onChange={(e) => setLanguage(e.target.value)}>
              <option value="en">English</option>
              <option value="ml">മലയാളം (Malayalam)</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
            {type === "driver" && (
              <>
                <div className="pt-2 text-sm font-semibold">Driver details</div>
                <input className="input" placeholder="Driving licence number" value={licenceNumber} onChange={(e) => setLicenceNumber(e.target.value)} />
                <label className="muted text-xs">Licence expiry</label>
                <input className="input" type="date" value={licenceExpiry} onChange={(e) => setLicenceExpiry(e.target.value)} />
                <input className="input" placeholder="Vehicle registration (e.g. KL 07 AB 1234)" value={vehicleRegNumber} onChange={(e) => setVehicleRegNumber(e.target.value)} />
                <select className="input" value={vehicleCategory} onChange={(e) => setVehicleCategory(e.target.value)}>
                  {cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
                <p className="muted text-xs">After signing up your account is reviewed by TOWNER before you receive bookings. An admin approves it from the Admin page.</p>
              </>
            )}
            {error && <p className="text-sm text-red-500">{error}</p>}
            <button className="btn-primary w-full" onClick={submit} disabled={busy}>{busy ? <Spinner /> : "Continue"}</button>
          </motion.div>
        )}
      </motion.div>
    </div>
  );
}
