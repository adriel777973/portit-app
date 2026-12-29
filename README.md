# TOWNER — real backend (Supabase)

This is the production-track version of TOWNER: real Google and phone
sign-in, a real Postgres database with row-level security, atomic driver
dispatch (no demo drivers, no automatic acceptance), real-time GPS tracking,
and an AI assistant that only ever reports what's actually in the database.

**I have not run this against a live Supabase project or on two physical
devices** — this sandbox has no network access to Supabase, Google, or
npm's package registry, and no second phone. Everything below has been
code-reviewed line by line and checked for syntax errors (zero found across
all 34 TypeScript files and 9 SQL functions), but **you will be the first
person to actually run it.** Section 10 below tells you exactly what that
means for what you should and shouldn't trust without testing it yourself.

## What changed across these audit passes

**Pass 2** turned up one real bug and one real Windows problem:

1. **Fixed — a driver could accept two jobs at once.** The app's UI hides
   the "Requests" list from a driver who already has an active job, but
   that was only a *frontend* convenience — nothing in the database itself
   stopped a second `accept_booking()` call (two browser tabs, a retried
   tap, or anyone calling the API directly) from assigning that driver a
   second job before finishing the first. `accept_booking()` gained a check
   for an existing active job.
2. **Fixed — my own setup instructions would have failed in your terminal.**
   Windows 11's default shell, Windows PowerShell 5.1, does not understand
   `&&` to chain commands and errors on a shortened `Expand-Archive` call
   without its full parameter names. Commands below are one per line.

**Pass 3** (this one) went looking specifically for race conditions and
unauthorized data access, and found two more real issues:

3. **Fixed — the pass-2 fix had its own race condition.** The EXISTS check
   added in pass 2 is correct for the ordinary case, but two
   `accept_booking()` calls for the *same* driver, fired at the same
   instant for two *different* bookings, target two different rows — so
   neither one blocks the other, and both EXISTS checks could pass before
   either commits. Added `bookings_one_active_per_driver`, a partial unique
   index on `bookings(driver_id)` that Postgres enforces at write time
   regardless of timing. `accept_booking()` now catches the resulting
   conflict and turns it into the same friendly error message. This is the
   difference between "shouldn't happen" and "cannot happen" — worth being
   precise about, since you specifically asked me to check for this.
4. **Fixed — an unaccepted driver could read a customer's phone number.**
   `bookings.customer_phone` was being set at booking creation time, and
   the RLS policy that lets approved, online drivers browse open
   ("searching") requests in their category — needed so they can decide
   whether to accept one — had no way to hide just that one column from
   them; Postgres row-level security controls whole rows, not individual
   columns within a row a user is otherwise allowed to see. Rather than
   restructure that policy (which the live "new request" realtime feed
   depends on), the column itself is now left blank until a driver is
   actually assigned: `Book.tsx` no longer sends the real number at
   creation, and `accept_booking()` fills it in, read fresh from the
   customer's profile, in the same atomic update that assigns the driver.
   So the real number only ever exists in a row at the moment a specific
   driver has already legitimately earned the right to see it.

If you already ran an earlier version of these SQL files against a live
Supabase project, re-running the updated ones is safe — every statement
uses `create or replace` / `create table if not exists` / `create index if
not exists`, so re-running only adds what's missing without touching your
existing data.

## What is genuinely real here

- **Google sign-in** via Supabase Auth + Google OAuth (`supabase.auth.signInWithOAuth`). No fake "signed in" state — if Supabase/Google reject it, you see the real error.
- **Phone OTP** via Supabase Auth (`signInWithOtp` / `verifyOtp`). This sends and verifies a real code through whatever SMS provider you configure in Supabase — see the cost note below. There is no local OTP generation and no code that auto-accepts a guess.
- **Accounts and driver records** are rows in Postgres (`profiles`, `driver_details`), created by a database trigger the instant someone signs in.
- **Bookings** are rows in `bookings`. Creating one does **not** assign a driver — it just becomes visible to approved, online drivers in that vehicle category.
- **Driver dispatch is atomic**: `accept_booking()` is a single `UPDATE ... WHERE status='searching' AND driver_id IS NULL`, and now also refuses a driver who already has an active job (see above). If two drivers tap Accept at the same instant, exactly one UPDATE matches; the other gets "This booking is no longer available." There is no demo driver, no random name, no 12-second timer.
- **Live tracking** is the driver's own `navigator.geolocation.watchPosition()`, written to `driver_locations` and pushed to the customer's screen via Supabase Realtime. The vehicle icon moves only when the real row changes.
- **Row-level security** enforces all of this in the database itself, not just in the UI — see `supabase/02_policies.sql`.
- **Admin approval** is a database function (`approve_driver`) that checks the caller's own `profiles.role = 'admin'` — there is no service-role key in the browser anywhere.

## What is still limited, and why

- **Phone OTP needs an SMS provider you configure yourself.** Supabase doesn't send SMS itself; it relays through Twilio, MessageBird, Vonage or TextLocal. None of these send SMS to Indian numbers for free in production — Twilio gives trial credit but trial accounts can only text numbers you've manually verified. Budget roughly ₹0.50–₹2 per SMS once you go live, or test with Supabase's "test phone numbers" feature (Authentication → Phone → add a test number + fixed OTP) at zero cost. Google sign-in has no such cost and is fully free.
- **Payments are not implemented.** Nothing charges a card or wallet. Fares are estimates shown to both sides; settle however you like for now.
- **Loyalty point redemption is disabled** (points are earned and shown, but can't be spent) until a payment flow exists to apply the discount safely.
- **Pricing and driver-document photos** are edited from the Supabase Table Editor / Storage, not from a UI, for now.
- **Nominatim (address search) and the public OSRM router are free, shared, rate-limited services** (Nominatim: ~1 request/second, for light use; OSRM demo server: no published SLA). Fine for testing; for production traffic, self-host OSRM and/or use a paid geocoder, or you'll eventually get rate-limited or blocked.

---

## 1. Get the project onto your Windows 11 laptop

You need **Windows PowerShell** for this, not Command Prompt. Press the
Windows key, type `PowerShell`, and open it (the blue icon, not the dark
"Terminal (Admin)" one — you don't need admin rights for any of this).

**1a. Install Node.js** (skip if `node -v` below already prints a version
18 or higher):

1. Go to **nodejs.org** and download the **LTS** installer (the button
   says "LTS", not "Current").
2. Run the downloaded `.msi` file, clicking Next through the defaults.
3. **Close and reopen PowerShell** (Node is added to your PATH during
   install, but an already-open window won't see it).
4. Check it worked:
   ```powershell
   node -v
   npm -v
   ```
   Both should print a version number (e.g. `v20.18.0` and `10.8.2`). If
   PowerShell says `node is not recognized`, reopen PowerShell again or
   restart the laptop — this is almost always a PATH that hasn't refreshed
   yet, not a real failure.

**1b. Unzip the project.** Move the ZIP file to somewhere simple first,
then run these commands **one line at a time** (do not try to join them
with `&&` — the PowerShell that ships with Windows 11 doesn't support
that):

```powershell
cd $HOME\Downloads
Expand-Archive -Path TOWNER-supabase.zip -DestinationPath TOWNER-supabase
cd TOWNER-supabase
```

If `Expand-Archive` says the destination already exists (because you ran
it before), add `-Force` to overwrite it:
```powershell
Expand-Archive -Path TOWNER-supabase.zip -DestinationPath TOWNER-supabase -Force
```

**1c. Install the project's packages** (downloads everything listed in
`package.json` — needs internet, takes a minute or two):
```powershell
npm install
```
No step here needs a compiler or "Build Tools for Visual Studio" — every
package in this project is plain JavaScript/TypeScript, nothing with
native Windows binaries, so a plain `npm install` is enough.

Do **not** run the app yet — `npm run dev` will start, but sign-in,
booking and tracking all need the Supabase project you set up in the next
sections first. Come back to "Run locally" (section 7) once you've done
sections 2–6.

---

## 2. Create the Supabase project

1. Go to supabase.com → New project. Pick a region close to India (e.g. Mumbai/`ap-south-1` if offered) and a strong database password.
2. Project Settings → API: copy the **Project URL** and **anon public key** → these go in `.env` as `VITE_SUPABASE_URL` / `VITE_SUPABASE_ANON_KEY`.
3. Same page: copy the **service_role** key → this goes only in Vercel's environment variables (`SUPABASE_SERVICE_ROLE_KEY`), never in `.env`/`VITE_*`, never committed.

## 3. Run the database setup

SQL Editor → New query → paste and run, **in this order**:
1. `supabase/01_schema.sql`
2. `supabase/02_policies.sql`
3. `supabase/03_seed.sql`

If any statement errors, stop and fix it before continuing — later files
depend on earlier ones. After running all three, verify it actually worked:
Table Editor (left sidebar) → you should see 6 tables (`profiles`,
`vehicle_categories`, `driver_details`, `bookings`, `booking_events`,
`driver_locations`) and `vehicle_categories` should already have 10 rows
in it from the seed file.

## 4. Configure Google OAuth

**In Google Cloud Console** (console.cloud.google.com):
1. Create (or pick) a project → APIs & Services → OAuth consent screen → set it up (External, add your email as a test user if it stays in "Testing").
2. APIs & Services → Credentials → Create credentials → OAuth client ID → type **Web application**.
3. Authorized redirect URIs: add `https://<your-project-ref>.supabase.co/auth/v1/callback` (find the exact value on the Supabase page in the next step — it shows you this).
4. Copy the generated **Client ID** and **Client secret**.

**In Supabase:** Authentication → Providers → Google → paste the Client ID and secret → Save.

**In your app:** Authentication → URL Configuration → set **Site URL** to where you'll run the app (`http://localhost:5173` for now — that's what `npm run dev` uses), and add it to **Redirect URLs** too.

**Test it:** once you reach section 7 and the app is running, click "Continue with Google" on the login screen. You should be sent to a real Google account-picker page, then back to the app signed in. If instead you get an error page from Supabase, the most common cause is the redirect URI in Google Cloud not matching Supabase's callback URL exactly — re-copy it.

## 5. Configure phone OTP (optional — skip if you only want Google sign-in)

Real SMS costs money once you go live (see the note above), so for
testing, use Supabase's free test numbers instead of a real SMS provider:

1. Authentication → Providers → Phone → enable it.
2. Scroll to **Phone Auth → Test Numbers** → add a number like
   `+919999999999` with a fixed code, e.g. `123456`.
3. In the app, enter that exact phone number and that exact code — it
   completes real sign-in through Supabase's real OTP verification logic,
   it just skips sending an actual text message. This costs nothing.

To send real SMS to real Indian numbers later, pick Twilio (or
MessageBird/Vonage/TextLocal) under the same Phone provider screen and
enter its Account SID, Auth Token and sender number — budget roughly
₹0.50–₹2 per message once you're off the trial tier.

You can skip this section entirely and ship with Google sign-in only; the
Login screen explains phone sign-in isn't set up if you do.

## 6. Make yourself an admin

After you've signed in at least once (so your `profiles` row exists), go
to Supabase's SQL Editor and run:
```sql
update profiles set role = 'admin' where email = 'you@example.com';
```
(Replace with the email you actually signed in with.) You'll then see
"Admin" in the sidebar and can approve driver accounts from `/admin`.

## 7. Environment variables

Still in PowerShell, inside the `TOWNER-supabase` folder:
```powershell
Copy-Item .env.example .env
notepad .env
```
Fill in the two values from section 2 step 2 and save/close Notepad:
```
VITE_SUPABASE_URL=https://your-project-ref.supabase.co
VITE_SUPABASE_ANON_KEY=your-anon-key-here
```
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `GEMINI_API_KEY` are **not**
used locally by Vite (no dev server for `/api` here) — set them in Vercel's
dashboard (Project → Settings → Environment Variables) once you deploy, so
the serverless AI function can read them there. Get a free Gemini key at
aistudio.google.com/apikey.

## 8. Run it — first real launch

Back in PowerShell, inside the project folder, one command at a time:
```powershell
npm run dev
```
Leave that window open — it's the server. It will print something like:
```
Local:   http://localhost:5173/
```
Hold Ctrl and click that link, or paste it into your browser. That is the
real app, talking to your real Supabase project. To stop the server later,
click into that PowerShell window and press `Ctrl+C`.

Register one account as **Customer**. For the driver account, use a
different browser (e.g. Chrome for one, Edge for the other), an incognito
window, or your phone on the same Wi-Fi pointed at your laptop's local
network address (PowerShell will also print a `Network:` URL for this) —
you need two genuinely separate signed-in sessions to test booking and
dispatch between a customer and a driver.

## 9. Deploy to Vercel (free tier, needed once you want this off your laptop)

1. Push this folder to a GitHub repo.
2. vercel.com → New Project → import the repo. Framework preset: Vite.
3. Add the environment variables from section 7 (all of them — the `VITE_*` ones too, so the build has them) plus `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`.
4. Deploy. Add the resulting `https://your-app.vercel.app` URL to Supabase's Site URL / Redirect URLs (section 4) and redeploy/retest sign-in.

## 10. What "it works" actually means right now

Be precise with yourself about this, because it matters: I verified every
file parses as valid TypeScript/SQL and re-read the authorization logic by
hand — I did **not** run this against a live Supabase project, a real
Google OAuth screen, or a second device, because this sandbox can't reach
any of those. So:

- **Could still break on first contact:** a typo'd env var, a Supabase
  region quirk, a Google Cloud setting named slightly differently than I
  described (Google's console changes its layout periodically), an SMS
  provider's exact field names.
- **Should work as designed, pending that first real run:** the
  auth flow, the RLS policies, the atomic dispatch, realtime tracking —
  this is the logic that was re-audited in this pass.
- **If something errors:** the app now has an error boundary (see
  `src/components/ErrorBoundary.tsx`) that shows the exact error text on
  screen instead of a blank page. Copy that text to me exactly and I can
  usually fix it in one pass, because now I'll be fixing a real reported
  error instead of guessing at one.

See `TESTING-CHECKLIST.md` for the exact step-by-step first-launch and
two-device test to run once sections 1–8 are done.

## What's deliberately NOT done (tell me if you want it next)

- Payments (Razorpay), refunds, invoices
- Push notifications (Firebase Cloud Messaging / web push) — realtime only works while a tab is open
- In-app chat (call button uses `tel:`, which needs a real phone number on both sides)
- Vehicle/driver-document photo upload UI (Supabase Storage bucket + upload form)
- Admin pricing/offers UI (edit `vehicle_categories` in the Table Editor for now)
- Automated tests
