-- TOWNER — starting vehicle categories and fares. Run AFTER 02_policies.sql.
-- Edit later from the Supabase Table Editor (table: vehicle_categories) —
-- that's the admin "pricing" control for now, until a dedicated UI exists.

insert into vehicle_categories (id, name, description, emoji, base_fare, base_km, per_km, capacity_kg) values
  ('two_wheeler',       'Two-Wheeler Delivery',   'Documents and small parcels', '🛵', 40,   3, 9,  15),
  ('three_wheeler',     'Three-Wheeler / Auto',   'Light goods around town',     '🛺', 90,   3, 15, 300),
  ('mini_truck',        'Mini Truck',             'Shop stock and bulk items',   '🚚', 250,  4, 20, 750),
  ('tata_ace',          'Tata Ace',               'Compact cargo carrier',       '🚐', 300,  4, 22, 750),
  ('pickup',            'Pickup Truck',           'Heavier loads, longer runs',  '🛻', 450,  4, 27, 1500),
  ('large_commercial',  'Large Commercial',       'Full truck loads',            '🚛', 1200, 5, 45, 8000),
  ('parcel',            'Parcel Delivery',        'Same-day parcels',            '📦', 60,   3, 11, 25),
  ('household',         'Household Shifting',     'Homes and flats, with helpers','🏠', 1500, 5, 35, 3000),
  ('furniture',         'Furniture Transport',    'Sofas, beds, wardrobes',      '🛋️', 600,  4, 28, 1000),
  ('business',          'Business Logistics',     'Regular B2B deliveries',      '🏢', 350,  4, 24, 1500)
on conflict (id) do nothing;
