import { Route, Routes } from "react-router-dom";
import { useAuth } from "./context/AuthContext";
import { SplashLoader } from "./components/Loader";
import { supabaseConfigured } from "./lib/supabase";
import AppShell from "./components/AppShell";
import Login from "./pages/Login";
import Onboarding from "./pages/Onboarding";
import Home from "./pages/Home";
import Book from "./pages/Book";
import Bookings from "./pages/Bookings";
import Track from "./pages/Track";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import About from "./pages/About";
import Rewards from "./pages/Rewards";
import TownerAi from "./pages/TownerAi";
import DriverHome from "./pages/DriverHome";
import Requests from "./pages/Requests";
import Job from "./pages/Job";
import Earnings from "./pages/Earnings";
import Admin from "./pages/Admin";
import ComingSoon from "./pages/ComingSoon";

function NotConfigured() {
  return (
    <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-4 px-6 text-center">
      <h1 className="font-display text-2xl font-extrabold">Supabase is not configured</h1>
      <p className="muted">Copy <code>.env.example</code> to <code>.env</code>, fill in <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> from your Supabase project (Project Settings → API), then restart the dev server. See README.md for the full setup guide.</p>
    </div>
  );
}

export default function App() {
  const { session, profile, loading, profileError, signOut } = useAuth();
  if (!supabaseConfigured) return <NotConfigured />;
  if (loading) return <SplashLoader />;
  if (!session) return <Login />;
  if (profileError) {
    return (
      <div className="mx-auto flex min-h-screen max-w-lg flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="font-display text-xl font-extrabold">Could not load your profile</h1>
        <p className="text-sm text-red-500">{profileError}</p>
        <p className="muted text-sm">If this mentions "permission denied" or a missing table, make sure you ran all three files in <code>supabase/</code> in order.</p>
        <button className="btn-ghost" onClick={() => signOut()}>Sign out</button>
      </div>
    );
  }
  if (!profile) return <SplashLoader label="Setting up your account" />;
  if (!profile.account_type) return <Onboarding />;

  const driver = profile.account_type === "driver";

  return (
    <Routes>
      <Route element={<AppShell />}>
        <Route index element={driver ? <DriverHome /> : <Home />} />
        <Route path="profile" element={<Profile />} />
        <Route path="settings" element={<Settings />} />
        <Route path="about" element={<About />} />
        <Route path="support" element={<ComingSoon title="Help and Support" note="Support tickets and FAQs arrive in a later phase." />} />
        <Route path="admin" element={<Admin />} />
        {driver ? (
          <>
            <Route path="requests" element={<Requests />} />
            <Route path="job/:id" element={<Job />} />
            <Route path="earnings" element={<Earnings />} />
          </>
        ) : (
          <>
            <Route path="book" element={<Book />} />
            <Route path="bookings" element={<Bookings />} />
            <Route path="track/:id" element={<Track />} />
            <Route path="rewards" element={<Rewards />} />
            <Route path="ai" element={<TownerAi />} />
            <Route path="offers" element={<ComingSoon title="Offers and Discounts" note="Managed from the admin dashboard (coming soon)." />} />
          </>
        )}
        <Route path="*" element={<ComingSoon title="Not found" note="That page does not exist." />} />
      </Route>
    </Routes>
  );
}
