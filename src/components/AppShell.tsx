import { useState } from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { Home, User, Truck, CalendarClock, History, Gift, Bot, Tag, LifeBuoy, Settings, Info, LogOut, Menu, X, Power, Wallet, ShieldCheck } from "lucide-react";
import { Logo } from "./Logo";
import { useAuth } from "../context/AuthContext";

const CUSTOMER_NAV = [
  ["/", "Home", Home], ["/profile", "My Profile", User], ["/book", "Book a Vehicle", Truck],
  ["/bookings", "My Bookings", CalendarClock], ["/bookings?tab=upcoming", "Upcoming Bookings", CalendarClock],
  ["/bookings?tab=previous", "Previous Trips", History], ["/rewards", "PORTit Rewards", Gift],
  ["/ai", "PORTit AI", Bot], ["/offers", "Offers and Discounts", Tag], ["/support", "Help and Support", LifeBuoy],
  ["/settings", "Settings", Settings], ["/about", "About PORTit", Info],
] as const;
const DRIVER_NAV = [
  ["/", "Driver Home", Power], ["/requests", "Booking Requests", Truck], ["/earnings", "Earnings", Wallet],
  ["/profile", "My Profile", User], ["/settings", "Settings", Settings], ["/support", "Help and Support", LifeBuoy], ["/about", "About TOWNER", Info],
] as const;

export default function AppShell() {
  const { profile, signOut } = useAuth();
  const [open, setOpen] = useState(false);
  const nav = useNavigate();
  const items = profile?.account_type === "driver" ? DRIVER_NAV : CUSTOMER_NAV;
  const isAdmin = profile?.role === "admin";

  const menu = (
    <nav className="flex h-full flex-col p-4">
      <div className="mb-6 flex items-center justify-between">
        <Logo />
        <button className="lg:hidden" onClick={() => setOpen(false)} aria-label="Close menu"><X /></button>
      </div>
      <div className="flex-1 space-y-1 overflow-y-auto">
        {items.map(([to, label, Icon]) => (
          <NavLink key={label} to={to} end={to === "/"} onClick={() => setOpen(false)}
            className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive && !to.includes("?") ? "bg-brand-500 text-white" : "hover:bg-black/5"}`}>
            <Icon size={18} />{label}
          </NavLink>
        ))}
        {isAdmin && (
          <NavLink to="/admin" onClick={() => setOpen(false)} className={({ isActive }) => `flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${isActive ? "bg-brand-500 text-white" : "hover:bg-black/5"}`}>
            <ShieldCheck size={18} />Admin
          </NavLink>
        )}
      </div>
      <button className="mt-3 flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium text-red-500 hover:bg-red-500/10" onClick={async () => { await signOut(); nav("/"); }}>
        <LogOut size={18} /> Logout
      </button>
    </nav>
  );

  return (
    <div className="flex min-h-screen">
      <aside className="hidden w-64 shrink-0 lg:block" style={{ background: "var(--surface)", borderRight: "1px solid var(--border)" }}>{menu}</aside>
      <AnimatePresence>
        {open && (
          <>
            <motion.div className="fixed inset-0 z-40 bg-black/50 lg:hidden" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setOpen(false)} />
            <motion.aside className="fixed inset-y-0 left-0 z-[9999] w-72 lg:hidden" style={{ background: "var(--surface)" }} initial={{ x: "-100%" }} animate={{ x: 0 }} exit={{ x: "-100%" }} transition={{ type: "tween", duration: 0.22 }}>{menu}</motion.aside>
          </>
        )}
      </AnimatePresence>
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex items-center gap-3 px-4 py-3 backdrop-blur lg:hidden" style={{ background: "color-mix(in srgb, var(--bg) 85%, transparent)" }}>
          <button onClick={() => setOpen(true)} aria-label="Open menu"><Menu /></button>
          <Logo size={28} />
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 p-4 lg:p-8"><Outlet /></main>
      </div>
    </div>
  );
}
