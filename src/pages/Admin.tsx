import { useEffect, useState } from "react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../context/AuthContext";
import { formatINR } from "../lib/fare";
import type { DriverDetails, Profile, Booking } from "../types";

interface DriverRow extends DriverDetails { profile?: Profile }

export default function Admin() {
  const { profile } = useAuth();
  const [drivers, setDrivers] = useState<DriverRow[]>([]);
  const [stats, setStats] = useState({ customers: 0, drivers: 0, activeDrivers: 0, bookings: 0, completed: 0, revenue: 0, pending: 0 });
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState("");

  const load = async () => {
    const { data: dd } = await supabase.from("driver_details").select("*, profile:profiles(*)").order("created_at", { ascending: false });
    setDrivers((dd ?? []) as any);
    const [{ count: customers }, { count: driverCount }, { count: activeDrivers }, { data: bookings }] = await Promise.all([
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("account_type", "customer"),
      supabase.from("profiles").select("id", { count: "exact", head: true }).eq("account_type", "driver"),
      supabase.from("driver_details").select("id", { count: "exact", head: true }).eq("status", "approved"),
      supabase.from("bookings").select("status,estimated_fare"),
    ]);
    const rows = (bookings ?? []) as Pick<Booking, "status" | "estimated_fare">[];
    setStats({
      customers: customers ?? 0, drivers: driverCount ?? 0, activeDrivers: activeDrivers ?? 0,
      bookings: rows.length, completed: rows.filter((b) => b.status === "completed").length,
      revenue: rows.filter((b) => b.status === "completed").reduce((s, b) => s + b.estimated_fare, 0),
      pending: ((dd ?? []) as DriverDetails[]).filter((d) => d.status === "pending").length,
    });
  };
  useEffect(() => { load(); }, []);

  const decide = async (id: string, status: "approved" | "rejected") => {
    setBusy(id); setError("");
    const { error: rpcErr } = await supabase.rpc("approve_driver", { p_driver_id: id, p_status: status });
    setBusy(null);
    if (rpcErr) setError(rpcErr.message); else load();
  };

  if (profile?.role !== "admin") return <p className="text-red-500">Not authorized. (This check also runs in the database — approve_driver() refuses anyone whose profiles.role isn't 'admin'.)</p>;

  return (
    <div className="space-y-6">
      <h1 className="font-display text-2xl font-extrabold">Admin</h1>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[["Customers", stats.customers], ["Drivers", stats.drivers], ["Active drivers", stats.activeDrivers], ["Bookings", stats.bookings], ["Completed", stats.completed], ["Revenue", formatINR(stats.revenue)], ["Pending reviews", stats.pending]].map(([l, v]) => (
          <div key={l as string} className="card p-3 text-center"><div className="font-display text-xl font-extrabold">{v}</div><div className="muted text-xs">{l}</div></div>
        ))}
      </div>
      {error && <p className="text-sm text-red-500">{error}</p>}
      <div>
        <h2 className="mb-2 font-display text-lg font-bold">Driver verification</h2>
        <div className="space-y-2">
          {drivers.map((d) => (
            <div key={d.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
              <div>
                <div className="font-semibold">{d.profile?.full_name || "(no name)"} <span className="muted text-xs">· {d.profile?.phone}</span></div>
                <div className="muted text-xs">{d.vehicle_reg_number} · {d.vehicle_category} · Licence {d.licence_number} (exp. {d.licence_expiry})</div>
              </div>
              <div className="flex items-center gap-2">
                <span className="rounded-full bg-brand-500/10 px-2 py-0.5 text-xs font-semibold capitalize text-brand-600">{d.status}</span>
                {d.status !== "approved" && <button className="btn-primary !px-3 !py-1.5 text-xs" disabled={busy === d.id} onClick={() => decide(d.id, "approved")}>Approve</button>}
                {d.status !== "rejected" && <button className="btn-danger !px-3 !py-1.5 text-xs" disabled={busy === d.id} onClick={() => decide(d.id, "rejected")}>Reject</button>}
              </div>
            </div>
          ))}
          {!drivers.length && <p className="muted text-sm">No drivers have registered yet.</p>}
        </div>
      </div>
      <p className="muted text-xs">Pricing lives in the <code>vehicle_categories</code> table — edit it from the Supabase Table Editor until a pricing UI is built here.</p>
    </div>
  );
}
