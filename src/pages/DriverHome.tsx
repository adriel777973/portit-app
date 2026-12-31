import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { supabase } from "../lib/supabase";
import { useDriverLocationSharing } from "../hooks/useDriverLocationSharing";
import { STATUS_LABEL, isPast } from "../lib/constants";
import { formatINR } from "../lib/fare";
import type { Booking, DriverDetails } from "../types";

export default function DriverHome() {
  const { user } = useAuth();
  const [driver, setDriver] = useState<DriverDetails | null>(null);
  const [active, setActive] = useState<Booking | null>(null);
  const [today, setToday] = useState<Booking[]>([]);
  const [allDone, setAllDone] = useState<Booking[]>([]);
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(true);
  const [driverError, setDriverError] = useState("");

  const load = async () => {
    if (!user) {
      setLoading(false);
      return;
    }

    setLoading(true);
    setDriverError("");

    const { data, error } = await supabase
      .from("driver_details")
      .select("*")
      .eq("id", user.id)
      .maybeSingle();

    if (error) {
      setDriver(null);
      setDriverError(error.message);
      setLoading(false);
      return;
    }

    if (!data) {
      setDriver(null);
      setDriverError(
        "No driver profile was found. Please contact PORTit support."
      );
      setLoading(false);
      return;
    }

    setDriver(data as DriverDetails);

    const { data: bookings, error: bookingError } = await supabase
      .from("bookings")
      .select("*")
      .eq("driver_id", user.id)
      .order("updated_at", { ascending: false });

    if (bookingError) {
      setDriverError(bookingError.message);
      setLoading(false);
      return;
    }

    const rows = (bookings ?? []) as Booking[];

    setActive(rows.find((b) => !isPast(b.status)) ?? null);

    const done = rows.filter((b) => b.status === "completed");
    setAllDone(done);

    const sod = new Date();
    sod.setHours(0, 0, 0, 0);

    setToday(done.filter((b) => new Date(b.updated_at) >= sod));

    setLoading(false);
  };

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  useEffect(() => {
    if (!user) return;

    const ch = supabase
      .channel("driver-home")
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "bookings",
          filter: `driver_id=eq.${user.id}`,
        },
        load
      )
      .subscribe();

    return () => {
      supabase.removeChannel(ch);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.id]);

  const { error: locError } = useDriverLocationSharing(
    user?.id,
    Boolean(driver?.online && driver.status === "approved" && !active)
  );

  const toggleOnline = async () => {
    if (!driver) return;

    setBusy(true);

    const { error } = await supabase.rpc("set_driver_online", {
      p_online: !driver.online,
    });

    setBusy(false);

    if (error) alert(error.message);
    else load();
  };

  if (loading) {
    return <p className="muted">Loading driver profile…</p>;
  }

  if (driverError) {
    return (
      <div className="card m-4 space-y-3 p-5">
        <h2 className="text-lg font-bold">Driver profile problem</h2>
        <p className="text-sm text-red-500">{driverError}</p>
        <button className="btn-primary" onClick={load}>
          Try again
        </button>
      </div>
    );
  }

  if (!driver) return null;

  const approved = driver.status === "approved";

  return (
    <div className="mx-auto max-w-lg space-y-4">
      <h1 className="font-display text-2xl font-extrabold">Driver home</h1>

      {!approved && (
        <div className="rounded-xl border border-amber-400/50 bg-amber-400/10 p-4 text-sm">
          {driver.status === "pending"
            ? "Your account is awaiting verification by PORTit. You will start receiving bookings once an admin approves you."
            : "Your verification was not approved. Please contact support."}
        </div>
      )}

      <div className="card flex items-center justify-between p-5">
        <div>
          <div className="font-semibold">
            {driver.online ? "You are online" : "You are offline"}
          </div>
          <div className="muted text-xs">
            {driver.online
              ? "Sharing your real location and visible to customers nearby."
              : "Go online to see booking requests."}
          </div>
        </div>

        <button
          className={driver.online ? "btn-ghost" : "btn-primary"}
          disabled={!approved || busy || Boolean(active)}
          onClick={toggleOnline}
        >
          {driver.online ? "Go offline" : "Go online"}
        </button>
      </div>

      {locError && <p className="text-sm text-red-500">{locError}</p>}

      {active && (
        <Link
          to={`/job/${active.id}`}
          className="card block p-4"
          style={{ background: "rgba(34,197,94,.08)" }}
        >
          <b>Active job · {STATUS_LABEL[active.status]}</b>
          <div className="muted text-sm">
            {active.pickup_address.split(",")[0]} →{" "}
            {active.drop_address.split(",")[0]}
          </div>
        </Link>
      )}

      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="card p-3">
          <div className="font-display text-xl font-extrabold">
            {formatINR(today.reduce((s, b) => s + b.estimated_fare, 0))}
          </div>
          <div className="muted text-xs">Today</div>
        </div>

        <div className="card p-3">
          <div className="font-display text-xl font-extrabold">
            {today.length}
          </div>
          <div className="muted text-xs">Trips today</div>
        </div>

        <div className="card p-3">
          <div className="font-display text-xl font-extrabold">
            {allDone.length}
          </div>
          <div className="muted text-xs">All trips</div>
        </div>
      </div>
    </div>
  );
}