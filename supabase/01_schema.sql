-- TOWNER — core schema. Run this in the Supabase SQL editor (Project → SQL Editor → New query),
-- then run 02_policies.sql, then 03_seed.sql. Order matters.

create extension if not exists "pgcrypto"; -- gen_random_uuid()

-- ---------------------------------------------------------------------------
-- profiles: one row per auth.users row. Created automatically by a trigger
-- (see handle_new_user below) the moment someone signs up with Google or phone.
-- ---------------------------------------------------------------------------
create table if not exists profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  full_name text not null default '',
  email text not null default '',
  phone text not null default '',
  avatar_url text not null default '',
  address text not null default '',
  language text not null default 'en',
  account_type text check (account_type in ('customer', 'driver')), -- null until onboarding is finished
  role text not null default 'user' check (role in ('user', 'admin')), -- 'admin' can ONLY be set directly in the SQL editor
  loyalty_points integer not null default 0,
  settings jsonb not null default '{"theme":"system","notifications":true}'::jsonb,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Runs as the Postgres owner (bypasses RLS) so it can insert a profile row
-- regardless of the policies below. Reads Google's name/photo from the
-- provider metadata when the user signed in with Google.
create or replace function handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, email, phone, avatar_url)
  values (
    new.id,
    coalesce(new.raw_user_meta_data ->> 'full_name', new.raw_user_meta_data ->> 'name', ''),
    coalesce(new.email, ''),
    coalesce(new.phone, ''),
    coalesce(new.raw_user_meta_data ->> 'avatar_url', new.raw_user_meta_data ->> 'picture', '')
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Blocks a normal client from ever changing role or loyalty_points directly.
-- loyalty_points is changed only by advance_booking() below; role is changed
-- only by you, running SQL directly in the Supabase SQL editor (which uses
-- the postgres superuser and so skips this trigger).
create or replace function protect_profile_columns()
returns trigger language plpgsql as $$
begin
  if (new.role is distinct from old.role or new.loyalty_points is distinct from old.loyalty_points)
     and coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') <> 'service_role' then
    raise exception 'role and loyalty_points cannot be changed from the client';
  end if;
  if old.account_type is not null and new.account_type is distinct from old.account_type then
    raise exception 'account_type cannot be changed once set';
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists protect_profile_columns_trg on profiles;
create trigger protect_profile_columns_trg before update on profiles
  for each row execute function protect_profile_columns();

-- ---------------------------------------------------------------------------
-- vehicle_categories: admin-editable pricing. Seeded in 03_seed.sql.
-- ---------------------------------------------------------------------------
create table if not exists vehicle_categories (
  id text primary key,
  name text not null,
  description text not null default '',
  emoji text not null default '🚚',
  base_fare numeric not null,
  base_km numeric not null,
  per_km numeric not null,
  capacity_kg numeric not null,
  active boolean not null default true
);

-- ---------------------------------------------------------------------------
-- driver_details: one row per driver profile. Created once by the driver
-- during onboarding with status = 'pending'; only approve_driver() below
-- (an admin-only function) may change `status`.
-- ---------------------------------------------------------------------------
create table if not exists driver_details (
  id uuid primary key references profiles (id) on delete cascade,
  licence_number text not null,
  licence_expiry date not null,
  vehicle_reg_number text not null,
  vehicle_category text not null references vehicle_categories (id),
  vehicle_photo_url text not null default '',
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  online boolean not null default false,
  created_at timestamptz not null default now()
);

create or replace function protect_driver_columns()
returns trigger language plpgsql as $$
begin
  if new.status is distinct from old.status
     and coalesce(current_setting('request.jwt.claims', true)::jsonb ->> 'role', '') <> 'service_role' then
    raise exception 'driver status can only be changed by an admin (approve_driver)';
  end if;
  if new.licence_number is distinct from old.licence_number
     or new.vehicle_reg_number is distinct from old.vehicle_reg_number
     or new.vehicle_category is distinct from old.vehicle_category then
    raise exception 'licence and vehicle details cannot be edited after registration; contact support';
  end if;
  return new;
end;
$$;
drop trigger if exists protect_driver_columns_trg on driver_details;
create trigger protect_driver_columns_trg before update on driver_details
  for each row execute function protect_driver_columns();

-- ---------------------------------------------------------------------------
-- bookings
-- ---------------------------------------------------------------------------
create table if not exists bookings (
  id uuid primary key default gen_random_uuid(),
  customer_id uuid not null references profiles (id),
  driver_id uuid references profiles (id),
  category_id text not null references vehicle_categories (id),
  pickup_address text not null,
  pickup_lat double precision not null,
  pickup_lng double precision not null,
  drop_address text not null,
  drop_lat double precision not null,
  drop_lng double precision not null,
  distance_meters numeric not null,
  duration_seconds numeric not null,
  estimated_fare numeric not null check (estimated_fare > 0),
  goods_description text not null default '',
  weight_kg numeric not null,
  item_count integer not null default 1,
  instructions text not null default '',
  scheduled_for text not null,
  customer_phone text not null default '', -- stays blank until accept_booking() assigns a driver; never set at creation, so a browsing driver can't read it before accepting
  driver_name text not null default '',
  driver_phone text not null default '',
  vehicle_reg text not null default '',
  status text not null default 'searching'
    check (status in ('searching','assigned','arriving','arrived','picked_up','started','completed','cancelled')),
  created_at timestamptz not null default now(),
  accepted_at timestamptz,
  updated_at timestamptz not null default now()
);
create index if not exists bookings_customer_idx on bookings (customer_id);
create index if not exists bookings_driver_idx on bookings (driver_id);
create index if not exists bookings_open_idx on bookings (category_id) where status = 'searching';

-- The actual, race-proof guarantee that a driver can only ever carry one
-- active job. The EXISTS check inside accept_booking() below gives a clean
-- error message in the ordinary case, but two simultaneous accept_booking()
-- calls for the SAME driver (two tabs, a retried tap, a direct API call)
-- target two DIFFERENT booking rows, so they don't lock against each other
-- and the EXISTS check alone can't stop both from passing at once. A unique
-- index is enforced by Postgres itself at write time regardless of timing,
-- so it's the real guarantee; accept_booking() catches the resulting error
-- and turns it into the same friendly message.
create unique index if not exists bookings_one_active_per_driver
  on bookings (driver_id)
  where driver_id is not null and status not in ('completed', 'cancelled');

-- Audit trail: every status change is appended here, never edited or deleted from the client.
create table if not exists booking_events (
  id bigint generated always as identity primary key,
  booking_id uuid not null references bookings (id) on delete cascade,
  status text not null,
  actor_id uuid,
  created_at timestamptz not null default now()
);

create or replace function log_booking_status_change()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status is distinct from old.status then
    insert into booking_events (booking_id, status, actor_id) values (new.id, new.status, auth.uid());
  end if;
  new.updated_at := now();
  return new;
end;
$$;
drop trigger if exists log_booking_status_change_trg on bookings;
create trigger log_booking_status_change_trg before update on bookings
  for each row execute function log_booking_status_change();

-- ---------------------------------------------------------------------------
-- driver_locations: the driver's own live position. active_booking_id links
-- it to the one job a customer is allowed to see it for; set to null outside
-- an active job, which stops that sharing immediately.
-- ---------------------------------------------------------------------------
create table if not exists driver_locations (
  driver_id uuid primary key references profiles (id) on delete cascade,
  lat double precision not null,
  lng double precision not null,
  heading double precision,
  active_booking_id uuid references bookings (id),
  updated_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- RPCs: the ONLY way driver_id is assigned, trip status advances, or a
-- driver is approved. Each is SECURITY DEFINER (runs with elevated rights)
-- but re-checks the caller's identity and role itself, so RLS below can
-- otherwise stay closed for these actions.
-- ---------------------------------------------------------------------------

-- Atomically assigns the first driver who calls this for a given booking.
-- The WHERE clause (status='searching' and driver_id is null) is what makes
-- two simultaneous accepts safe: only one UPDATE can match and return a row.
create or replace function accept_booking(p_booking_id uuid)
returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_driver uuid := auth.uid();
  v_name text; v_phone text; v_cat text; v_reg text; v_status text;
  v_row bookings;
begin
  if v_driver is null then raise exception 'Not authenticated'; end if;

  select full_name, phone into v_name, v_phone from profiles where id = v_driver;
  select vehicle_category, vehicle_reg_number, status into v_cat, v_reg, v_status
    from driver_details where id = v_driver;

  if v_status is distinct from 'approved' then
    raise exception 'Only approved drivers can accept bookings';
  end if;

  -- A driver can only ever be carrying one job. This check catches the
  -- ordinary case with a clean message; the unique index
  -- bookings_one_active_per_driver (above) is what actually makes it
  -- impossible even when two accept_booking() calls for this same driver
  -- race each other on two different bookings at once — see the exception
  -- handler below.
  if exists (
    select 1 from bookings
    where driver_id = v_driver and status not in ('completed', 'cancelled')
  ) then
    raise exception 'You already have an active job. Finish or cancel it before accepting another.';
  end if;

  begin
    update bookings
      set driver_id = v_driver, status = 'assigned', driver_name = v_name, driver_phone = v_phone,
          vehicle_reg = v_reg, accepted_at = now(),
          -- Only now — once this exact booking has a driver — does the real
          -- phone number get written in. Until this moment it was blank, so
          -- no driver browsing open requests could ever have read it.
          customer_phone = coalesce((select phone from profiles where id = bookings.customer_id), '')
      where id = p_booking_id and status = 'searching' and driver_id is null and category_id = v_cat
      returning * into v_row;
  exception when unique_violation then
    -- Lost the race against another accept_booking() call for this same
    -- driver that committed a split second earlier. Same message as the
    -- EXISTS check above — the caller doesn't need to know which path caught it.
    raise exception 'You already have an active job. Finish or cancel it before accepting another.';
  end;

  if v_row.id is null then
    raise exception 'This booking is no longer available';
  end if;

  insert into driver_locations (driver_id, lat, lng, active_booking_id, updated_at)
    values (v_driver, 0, 0, p_booking_id, now())
    on conflict (driver_id) do update set active_booking_id = excluded.active_booking_id, updated_at = now();

  return v_row;
end;
$$;
grant execute on function accept_booking(uuid) to authenticated;

-- Moves a job forward exactly one step at a time, only for the driver it is
-- assigned to, and credits loyalty points to the customer on completion.
create or replace function advance_booking(p_booking_id uuid, p_new_status text)
returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_driver uuid := auth.uid();
  v_row bookings;
  v_next jsonb := '{"assigned":"arriving","arriving":"arrived","arrived":"picked_up","picked_up":"started","started":"completed"}'::jsonb;
begin
  select * into v_row from bookings where id = p_booking_id and driver_id = v_driver for update;
  if v_row.id is null then raise exception 'Booking not found, or it is not assigned to you'; end if;
  if v_next ->> v_row.status is distinct from p_new_status then
    raise exception 'Cannot move from % to %', v_row.status, p_new_status;
  end if;

  update bookings set status = p_new_status where id = p_booking_id returning * into v_row;

  if p_new_status = 'completed' then
    update driver_locations set active_booking_id = null where driver_id = v_driver;
    update profiles set loyalty_points = loyalty_points + floor(v_row.estimated_fare / 100 * 5)
      where id = v_row.customer_id;
  end if;

  return v_row;
end;
$$;
grant execute on function advance_booking(uuid, text) to authenticated;

-- Customer cancellation is simple enough to allow via a normal RLS UPDATE
-- policy (see 02_policies.sql); this helper just also clears tracking.
create or replace function cancel_booking(p_booking_id uuid)
returns bookings
language plpgsql security definer set search_path = public as $$
declare
  v_row bookings;
begin
  update bookings set status = 'cancelled'
    where id = p_booking_id and customer_id = auth.uid() and status in ('searching','assigned','arriving')
    returning * into v_row;
  if v_row.id is null then raise exception 'This booking cannot be cancelled now'; end if;
  if v_row.driver_id is not null then
    update driver_locations set active_booking_id = null where driver_id = v_row.driver_id;
  end if;
  return v_row;
end;
$$;
grant execute on function cancel_booking(uuid) to authenticated;

-- The only way driver_details.status changes. Checks the CALLER's own
-- profiles.role, so no service-role key is ever needed in the browser —
-- you make yourself admin once via SQL (see README), then approve drivers
-- from the Admin page using your own logged-in session.
create or replace function approve_driver(p_driver_id uuid, p_status text)
returns driver_details
language plpgsql security definer set search_path = public as $$
declare v_row driver_details;
begin
  if not exists (select 1 from profiles where id = auth.uid() and role = 'admin') then
    raise exception 'Not authorized';
  end if;
  if p_status not in ('approved','rejected','pending') then raise exception 'Invalid status'; end if;
  update driver_details set status = p_status where id = p_driver_id returning * into v_row;
  return v_row;
end;
$$;
grant execute on function approve_driver(uuid, text) to authenticated;

-- Lets the driver flip their own online/offline switch, but only while approved.
create or replace function set_driver_online(p_online boolean)
returns driver_details
language plpgsql security definer set search_path = public as $$
declare v_row driver_details;
begin
  update driver_details set online = p_online
    where id = auth.uid() and (p_online = false or status = 'approved')
    returning * into v_row;
  if v_row.id is null then raise exception 'Only approved drivers can go online'; end if;
  return v_row;
end;
$$;
grant execute on function set_driver_online(boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Realtime: lets the web app subscribe to row changes via Supabase Realtime.
-- ---------------------------------------------------------------------------
alter publication supabase_realtime add table bookings;
alter publication supabase_realtime add table driver_locations;
