import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import { useAuth } from "../context/AuthContext";
import { Logo } from "../components/Logo";
import { Spinner } from "../components/Loader";
import { supabaseConfigured } from "../lib/supabase";

const RESEND_SECONDS = 30;
const isValidIndianMobile = (n: string) => /^[6-9]\d{9}$/.test(n);

export default function Login() {
  const { signInWithGoogle, sendOtp, verifyOtp } = useAuth();
  const [mode, setMode] = useState<"choose" | "phone" | "otp">("choose");
  const [phone, setPhone] = useState("");
  const [otp, setOtp] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [countdown, setCountdown] = useState(0);
  const timer = useRef<number>();

  useEffect(() => {
    if (countdown <= 0) return;
    const t = window.setTimeout(() => setCountdown((c) => c - 1), 1000);
    return () => window.clearTimeout(t);
  }, [countdown]);

  const google = async () => {
    setError(""); setBusy(true);
    try { await signInWithGoogle(); }
    catch (e: any) { setError(friendly(e)); setBusy(false); }
    // On success the browser navigates away to Google, so no finally-reset here.
  };

  const send = async () => {
    setError("");
    if (!isValidIndianMobile(phone)) return setError("Enter a valid 10-digit Indian mobile number.");
    setBusy(true);
    try { await sendOtp("+91" + phone); setMode("otp"); setCountdown(RESEND_SECONDS); }
    catch (e: any) { setError(friendly(e)); }
    finally { setBusy(false); }
  };

  const verify = async () => {
    setError("");
    if (!/^\d{4,8}$/.test(otp)) return setError("Enter the code you received by SMS.");
    setBusy(true);
    try { await verifyOtp("+91" + phone, otp); }
    catch (e: any) { setError(friendly(e)); }
    finally { setBusy(false); }
  };

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-between px-6 py-10">
      <Logo />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="my-10">
        <h1 className="font-display text-4xl font-extrabold leading-tight">
          Move anything,<br /><span className="text-brand-500">anywhere in Ernakulam.</span>
        </h1>
        <p className="muted mt-3">Book a vehicle for parcels, furniture, shifting and business deliveries.</p>

        {!supabaseConfigured && (
          <div className="mt-5 rounded-xl border border-amber-400/50 bg-amber-400/10 p-3 text-sm">
            Supabase is not configured. Copy <code>.env.example</code> to <code>.env</code> and fill in your project URL and anon key, then restart the dev server.
          </div>
        )}

        <div className="card mt-8 space-y-4 p-5">
          {mode === "choose" && (
            <>
              <button className="btn-primary w-full" onClick={google} disabled={busy || !supabaseConfigured}>
                {busy ? <Spinner /> : "Continue with Google"}
              </button>
              <div className="muted text-center text-xs">or</div>
              <button className="btn-ghost w-full" onClick={() => setMode("phone")} disabled={!supabaseConfigured}>
                Continue with mobile number
              </button>
              <p className="muted text-xs">
                Phone sign-in requires an SMS provider to be configured in your Supabase project (see README). Google sign-in works as soon as Supabase and Google OAuth are set up.
              </p>
            </>
          )}
          {mode === "phone" && (
            <>
              <label className="text-sm font-medium">Mobile number</label>
              <div className="flex gap-2">
                <div className="input flex w-20 items-center justify-center font-semibold">+91</div>
                <input className="input" inputMode="numeric" maxLength={10} placeholder="98765 43210" value={phone} onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))} />
              </div>
              <button className="btn-primary w-full" onClick={send} disabled={busy}>{busy ? <Spinner /> : "Send OTP"}</button>
              <button className="muted w-full text-sm" onClick={() => setMode("choose")}>Back</button>
            </>
          )}
          {mode === "otp" && (
            <>
              <p className="text-sm">Enter the code sent to <b>+91 {phone}</b></p>
              <input className="input text-center text-xl tracking-[0.5em]" inputMode="numeric" maxLength={8} autoFocus value={otp} onChange={(e) => setOtp(e.target.value.replace(/\D/g, ""))} />
              <button className="btn-primary w-full" onClick={verify} disabled={busy}>{busy ? <Spinner /> : "Verify and continue"}</button>
              <button className="muted w-full text-sm disabled:opacity-60" disabled={countdown > 0 || busy} onClick={send}>
                {countdown > 0 ? `Resend OTP in ${countdown}s` : "Resend OTP"}
              </button>
            </>
          )}
          {error && <p className="text-sm text-red-500">{error}</p>}
        </div>
      </motion.div>
      <p className="muted text-center text-xs">
        By continuing you agree to the Terms and Privacy Policy.<br />
        Designed and developed by Adriel Disny – Founder of TOWNER.
      </p>
    </div>
  );
}

function friendly(e: any): string {
  const msg = String(e?.message || "");
  if (/sms.*provider|unable to send/i.test(msg)) return "SMS sign-in is not configured for this project yet (no SMS provider set up in Supabase Auth). Use Google sign-in, or see the README to add Twilio/MessageBird.";
  if (/popup|cancel/i.test(msg)) return "Sign-in was cancelled.";
  if (/token.*expired|otp.*expired/i.test(msg)) return "That code has expired. Request a new one.";
  if (/invalid.*otp|invalid.*token/i.test(msg)) return "That code is incorrect.";
  if (/rate limit/i.test(msg)) return "Too many attempts. Please wait a while and try again.";
  return msg || "Something went wrong. Please try again.";
}
