import { useAuth } from "../context/AuthContext";
import { formatINR } from "../lib/fare";

export default function Rewards() {
  const { profile } = useAuth();
  const pts = profile?.loyalty_points ?? 0;
  return (
    <div className="mx-auto max-w-lg space-y-5">
      <h1 className="font-display text-2xl font-extrabold">TOWNER Rewards</h1>
      <div className="card p-5"><div className="muted text-sm">Available points</div><div className="font-display text-5xl font-extrabold text-brand-500">{pts}</div><div className="muted mt-1 text-xs">Every ₹100 spent on a completed trip earns 5 points. Credited automatically by the database when a trip is marked completed.</div></div>
      <div className="card p-5">
        <h2 className="mb-2 font-semibold">Redeem</h2>
        {[[100, 20], [250, 50], [500, 120]].map(([p, d]) => (
          <div key={p} className="flex items-center justify-between border-t py-2 text-sm first:border-t-0" style={{ borderColor: "var(--border)" }}>
            <span>{p} points → {formatINR(d)} discount</span>
            <button className="btn-ghost !px-3 !py-1.5 text-xs" disabled>{pts >= p ? "Available" : "Locked"}</button>
          </div>
        ))}
        <p className="muted mt-3 text-xs">Redemption is disabled for now: applying a discount at checkout needs the payment flow (Razorpay) wired up first, so points can't be spent twice.</p>
      </div>
    </div>
  );
}
