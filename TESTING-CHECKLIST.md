# TOWNER — first real launch testing checklist

Do this after finishing sections 1–8 of `README.md`. Check things off as
you go; if any step fails, stop and send me the exact error text (the
on-screen error box, or your browser's console — F12 → Console tab) rather
than a description like "it didn't work" — the exact text is what lets me
fix the real problem instead of guessing.

## Part A — does it start at all?

- [ ] `npm run dev` prints a `Local:` URL with no red error text above it
- [ ] Opening that URL shows the TOWNER login screen (orange branding), not a blank page
- [ ] No error box appears (the app now shows a visible error box with
      copyable text instead of a blank page if something does crash —
      that box appearing is itself useful information, not a dead end)

## Part B — Google sign-in (do this first; it costs nothing and has no SMS step)

- [ ] Click "Continue with Google" → you're sent to a real accounts.google.com page, not an in-app fake dialog
- [ ] Pick/enter your Google account → you land back in TOWNER, signed in
- [ ] You're asked to choose Customer or Driver (first-time only)
- [ ] Choosing Customer shows the customer home screen with the map
- [ ] Signing out and back in again returns you to the same account, same role

## Part C — phone sign-in (only if you set up a test number per README section 5)

- [ ] Entering the exact test number shows an OTP field
- [ ] Entering the exact fixed test code signs you in
- [ ] Entering the wrong code shows a real rejection, not a silent success
- [ ] Entering a real phone number with no SMS provider configured shows
      a clear "phone sign-in isn't set up yet" message, not a crash

## Part D — the map and booking flow

- [ ] The map loads and is centered on Ernakulam district, not somewhere else or blank
- [ ] Browser asks for location permission; allowing it shows your real position
- [ ] Typing an address into pickup/drop shows real suggestions (this is Nominatim — if it's slow, that's its free-tier rate limit, not a bug)
- [ ] Dragging a pin updates the address text, and vice versa
- [ ] After confirming pickup + drop, a route line and a distance/time estimate appear (this is OSRM — occasionally slow or briefly down, since it's a shared free demo server)
- [ ] All 10 vehicle categories are listed with a fare estimate each
- [ ] Tapping Book creates the booking and takes you to the tracking screen, which shows "Looking for a driver"

## Part E — the two-device dispatch test (the real point of all this)

You need two genuinely separate signed-in sessions — e.g. your laptop
(Chrome) as the customer and your phone, or a different browser/incognito
window, as the driver.

- [ ] **Device 2 (driver):** sign in with a *different* account than Device 1, choose Driver, fill in vehicle category + registration number
- [ ] **You, as admin** (section 6 of README): open `/admin`, find that driver, tap Approve
- [ ] **Device 2:** go online on Driver Home
- [ ] **Device 1 (customer):** book a vehicle in the same category Device 2 registered
- [ ] **Device 2:** the booking appears in "Requests" within a few seconds (Realtime) — tap Accept
- [ ] **Device 1:** tracking screen updates to "Driver Assigned" within a second or two, showing the real driver's name and vehicle, not a placeholder
- [ ] **Device 2:** allow location permission — a vehicle marker appears on Device 1's map and moves as Device 2 physically moves (or as you move Device 2's position via your browser's dev-tools geolocation override, if testing on one laptop)
- [ ] **Device 2:** step through Arriving → Arrived → Picked Up → Started → Complete, one tap at a time
- [ ] **Device 1:** each status change appears live, without refreshing the page
- [ ] **Device 1:** loyalty points increase by `floor(fare/100*5)` after completion — check `/rewards`

## Part F — the specific things these audit passes fixed

- [ ] With Device 2 still mid-job (any status before Complete/Cancelled),
      open the Requests page again (or call the API a second time) — it
      should **not** be possible to accept a second booking, even a
      *different* one. Either the page stays hidden, or if you force it,
      the database itself should reject it with "You already have an
      active job." If a driver somehow ends up assigned to two bookings
      at once, tell me immediately — it means the SQL fix didn't apply
      (check that you re-ran the latest `01_schema.sql`, which now
      includes the `bookings_one_active_per_driver` unique index, not
      just the earlier check).
- [ ] Before Device 2 accepts the booking, open Supabase's Table Editor →
      `bookings` table → find that row → `customer_phone` column should
      be **empty**. After Device 2 taps Accept, re-check the same row —
      it should now show the real customer phone number. If it's already
      populated before any driver has accepted, that's the exposure this
      pass fixed not working — tell me.

## If something fails

Note which checkbox failed, copy the exact error text (on-screen error
box, or browser console via F12), and send both to me. "Step X failed: ..."
is far more useful than "it's broken" — I can't see your screen or your
Supabase project from here, so the exact text is the only diagnostic I have.
