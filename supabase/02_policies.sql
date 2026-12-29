-- TOWNER — Row Level Security. Run AFTER 01_schema.sql.
-- With RLS enabled and no policy for an action, that action is refused for
-- everyone except the service role — so anything not explicitly opened here
-- stays closed by default.

alter table profiles enable row level security;
alter table driver_details enable row level security;
alter table vehicle_categories enable row level security;
alter table bookings enable row level security;
alter table booking_events enable row level security;
alter table driver_locations enable row level security;

-- ---------------------------------------------------------------------------
-- profiles
-- ---------------------------------------------------------------------------
create policy "profiles_select_own_or_admin" on profiles
  for select using (id = auth.uid() or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin'));

-- INSERT happens via the handle_new_user trigger (security definer), not the
-- client, so no INSERT policy is granted to authenticated users here.

create policy "profiles_update_own" on profiles
  for update using (id = auth.uid())
  with check (id = auth.uid()); -- protect_profile_columns_trg blocks role/loyalty_points/account_type changes

-- ---------------------------------------------------------------------------
-- vehicle_categories — public reference data, read-only from the client
-- ---------------------------------------------------------------------------
create policy "categories_select_all" on vehicle_categories for select using (true);
-- No insert/update/delete policy: change pricing via the Supabase SQL editor or table editor.

-- ---------------------------------------------------------------------------
-- driver_details
-- ---------------------------------------------------------------------------
create policy "driver_details_select_own_or_admin" on driver_details
  for select using (
    id = auth.uid()
    or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
  );

create policy "driver_details_insert_own" on driver_details
  for insert with check (
    id = auth.uid()
    and status = 'pending'
    and online = false
    and exists (select 1 from profiles p where p.id = auth.uid() and p.account_type = 'driver')
  );

create policy "driver_details_update_own" on driver_details
  for update using (id = auth.uid())
  with check (id = auth.uid()); -- protect_driver_columns_trg blocks status/licence/vehicle edits

-- ---------------------------------------------------------------------------
-- bookings
-- ---------------------------------------------------------------------------
-- A customer sees their own bookings. An assigned driver sees their job. An
-- approved driver also sees open ("searching") requests in their own vehicle
-- category, so they can decide whether to accept — but only while online.
create policy "bookings_select" on bookings
  for select using (
    customer_id = auth.uid()
    or driver_id = auth.uid()
    or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
    or (
      status = 'searching'
      and exists (
        select 1 from driver_details d
        where d.id = auth.uid() and d.status = 'approved' and d.online = true and d.vehicle_category = bookings.category_id
      )
    )
  );

create policy "bookings_insert_own" on bookings
  for insert with check (
    customer_id = auth.uid()
    and status = 'searching'
    and driver_id is null
    and exists (select 1 from profiles p where p.id = auth.uid() and p.account_type = 'customer')
  );

-- The only direct client UPDATE allowed is a customer cancelling their own
-- booking before pickup. Acceptance and every later status change go through
-- accept_booking() / advance_booking(), which run as SECURITY DEFINER and so
-- are not limited by this policy.
create policy "bookings_cancel_own" on bookings
  for update using (customer_id = auth.uid() and status in ('searching','assigned','arriving'))
  with check (customer_id = auth.uid() and status = 'cancelled');

-- ---------------------------------------------------------------------------
-- booking_events — read-only audit trail
-- ---------------------------------------------------------------------------
create policy "booking_events_select" on booking_events
  for select using (
    exists (
      select 1 from bookings b
      where b.id = booking_events.booking_id and (b.customer_id = auth.uid() or b.driver_id = auth.uid())
    )
    or exists (select 1 from profiles p where p.id = auth.uid() and p.role = 'admin')
  );

-- ---------------------------------------------------------------------------
-- driver_locations
-- ---------------------------------------------------------------------------
-- A driver may read and write only their own row. A customer may read a
-- driver's row only while that row's active_booking_id points at a live
-- (not completed/cancelled) booking of theirs — so sharing stops the moment
-- the job ends or is handed off.
create policy "driver_locations_select" on driver_locations
  for select using (
    driver_id = auth.uid()
    or exists (
      select 1 from bookings b
      where b.id = driver_locations.active_booking_id
        and b.customer_id = auth.uid()
        and b.status not in ('completed', 'cancelled')
    )
  );

create policy "driver_locations_insert_own" on driver_locations
  for insert with check (driver_id = auth.uid());

create policy "driver_locations_update_own" on driver_locations
  for update using (driver_id = auth.uid())
  with check (
    driver_id = auth.uid()
    and (
      active_booking_id is null
      or exists (select 1 from bookings b where b.id = active_booking_id and b.driver_id = auth.uid())
    )
  );
