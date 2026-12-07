-- TripSplit Initial Database Schema
-- Run in Supabase SQL Editor

-- ═══════════════════════════════════════
-- TRIPS
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS trips (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL,
  origin        text NOT NULL,
  destination   text NOT NULL,
  start_date    date NOT NULL,
  end_date      date NOT NULL,
  currency      text NOT NULL DEFAULT 'INR',
  budget        numeric(12,2),
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  join_code     text UNIQUE NOT NULL DEFAULT substr(md5(random()::text),1,8),
  is_demo       boolean NOT NULL DEFAULT false,
  created_by    uuid REFERENCES auth.users(id),
  created_at    timestamptz DEFAULT now()
);

-- ═══════════════════════════════════════
-- TRIP_MEMBERS
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS trip_members (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id       uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id       uuid REFERENCES auth.users(id),   -- null for guest/demo members
  display_name  text NOT NULL,
  role          text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at     timestamptz NOT NULL DEFAULT now(),
  left_at       timestamptz,                       -- null = still active
  UNIQUE(trip_id, user_id)
);

-- ═══════════════════════════════════════
-- STOPS (itinerary stops, ordered by position)
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS stops (
  id                    uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id               uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  name                  text NOT NULL,
  lat                   numeric,
  lng                   numeric,
  position              integer NOT NULL,          -- 0-indexed
  arrival_at            timestamptz,
  departure_at          timestamptz,
  duration_hours        numeric,
  notes                 text,
  travel_mode_from_prev text DEFAULT 'car' CHECK (travel_mode_from_prev IN ('car','bus','train','flight','bike','walk') OR travel_mode_from_prev IS NULL)
);

-- ═══════════════════════════════════════
-- EXPENSES
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS expenses (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id         uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title           text NOT NULL,
  amount          numeric(12,2) NOT NULL,
  currency        text NOT NULL DEFAULT 'INR',
  amount_in_base  numeric(12,2) NOT NULL,          -- normalized to trip currency
  category        text NOT NULL DEFAULT 'other' CHECK (category IN ('stay','food','transport','activities','shopping','other')),
  expense_date    date NOT NULL,
  paid_by         uuid NOT NULL REFERENCES trip_members(id),
  split_type      text NOT NULL DEFAULT 'equal' CHECK (split_type IN ('equal','exact')),
  is_fixed_cost   boolean NOT NULL DEFAULT false,
  notes           text,
  receipt_url     text,
  created_by      uuid REFERENCES auth.users(id),
  created_at      timestamptz DEFAULT now()
);

-- ═══════════════════════════════════════
-- EXPENSE_SPLITS
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS expense_splits (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  expense_id          uuid NOT NULL REFERENCES expenses(id) ON DELETE CASCADE,
  member_id           uuid NOT NULL REFERENCES trip_members(id),
  amount              numeric(12,2) NOT NULL,
  override_eligible   boolean NOT NULL DEFAULT false
);

-- ═══════════════════════════════════════
-- ACTIVITY_FEED (broadcast & persistent log)
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS activity_feed (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  actor_name  text NOT NULL,
  event_type  text NOT NULL,
  payload     jsonb,
  created_at  timestamptz DEFAULT now()
);

-- ═══════════════════════════════════════
-- RLS HELPER FUNCTIONS (SECURITY DEFINER prevents recursion)
-- ═══════════════════════════════════════
CREATE OR REPLACE FUNCTION is_trip_member(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM trip_members
    WHERE trip_id = p_trip_id
      AND user_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION is_active_trip_member(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM trip_members
    WHERE trip_id = p_trip_id
      AND user_id = auth.uid()
      AND left_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION is_trip_admin(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM trip_members
    WHERE trip_id = p_trip_id
      AND user_id = auth.uid()
      AND role = 'admin'
  );
$$;

CREATE OR REPLACE FUNCTION is_demo_trip(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM trips
    WHERE id = p_trip_id
      AND is_demo = true
  );
$$;

-- Public invite preview without exposing private trip rows
CREATE OR REPLACE FUNCTION get_trip_preview_by_code(p_code text)
RETURNS TABLE (
  id uuid,
  name text,
  origin text,
  destination text,
  start_date date,
  end_date date,
  currency text,
  status text,
  member_count bigint
)
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT
    t.id, t.name, t.origin, t.destination, t.start_date, t.end_date, t.currency, t.status,
    (SELECT count(*) FROM trip_members tm WHERE tm.trip_id = t.id AND tm.left_at IS NULL) AS member_count
  FROM trips t
  WHERE lower(t.join_code) = lower(p_code)
  LIMIT 1;
$$;

-- ═══════════════════════════════════════
-- ROW LEVEL SECURITY POLICIES
-- ═══════════════════════════════════════
ALTER TABLE trips ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS trips_select ON trips;
CREATE POLICY trips_select ON trips FOR SELECT
  USING (is_trip_member(id) OR is_demo = true OR created_by = auth.uid());
DROP POLICY IF EXISTS trips_insert ON trips;
CREATE POLICY trips_insert ON trips FOR INSERT
  WITH CHECK (created_by = auth.uid());
DROP POLICY IF EXISTS trips_update ON trips;
CREATE POLICY trips_update ON trips FOR UPDATE
  USING (is_trip_admin(id));
DROP POLICY IF EXISTS trips_delete ON trips;
CREATE POLICY trips_delete ON trips FOR DELETE
  USING (is_trip_admin(id));

ALTER TABLE trip_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS members_select ON trip_members;
CREATE POLICY members_select ON trip_members FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS members_insert ON trip_members;
CREATE POLICY members_insert ON trip_members FOR INSERT
  WITH CHECK (is_trip_admin(trip_id) OR user_id = auth.uid());
DROP POLICY IF EXISTS members_update ON trip_members;
CREATE POLICY members_update ON trip_members FOR UPDATE
  USING (is_trip_admin(trip_id));
DROP POLICY IF EXISTS members_delete ON trip_members;
CREATE POLICY members_delete ON trip_members FOR DELETE
  USING (is_trip_admin(trip_id));

ALTER TABLE stops ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS stops_select ON stops;
CREATE POLICY stops_select ON stops FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS stops_write ON stops;
CREATE POLICY stops_write ON stops FOR ALL
  USING (is_trip_member(trip_id))
  WITH CHECK (is_trip_member(trip_id));

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS expenses_select ON expenses;
CREATE POLICY expenses_select ON expenses FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS expenses_write ON expenses;
CREATE POLICY expenses_write ON expenses FOR ALL
  USING (is_trip_member(trip_id))
  WITH CHECK (is_trip_member(trip_id));

ALTER TABLE expense_splits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS splits_select ON expense_splits;
CREATE POLICY splits_select ON expense_splits FOR SELECT
  USING (expense_id IN (
    SELECT id FROM expenses WHERE is_trip_member(trip_id) OR is_demo_trip(trip_id)
  ));
DROP POLICY IF EXISTS splits_write ON expense_splits;
CREATE POLICY splits_write ON expense_splits FOR ALL
  USING (expense_id IN (
    SELECT id FROM expenses WHERE is_trip_member(trip_id)
  ))
  WITH CHECK (expense_id IN (
    SELECT id FROM expenses WHERE is_trip_member(trip_id)
  ));

ALTER TABLE activity_feed ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS feed_select ON activity_feed;
CREATE POLICY feed_select ON activity_feed FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS feed_insert ON activity_feed;
CREATE POLICY feed_insert ON activity_feed FOR INSERT
  WITH CHECK (is_trip_member(trip_id));

-- ═══════════════════════════════════════
-- REALTIME PUBLICATION
-- ═══════════════════════════════════════
ALTER PUBLICATION supabase_realtime ADD TABLE expenses, expense_splits, stops, trip_members, activity_feed;

-- ═══════════════════════════════════════
-- STORAGE BUCKET FOR RECEIPTS
-- ═══════════════════════════════════════
INSERT INTO storage.buckets (id, name, public)
VALUES ('receipts', 'receipts', true)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS receipts_public_read ON storage.objects;
CREATE POLICY receipts_public_read ON storage.objects FOR SELECT
  USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS receipts_auth_upload ON storage.objects;
CREATE POLICY receipts_auth_upload ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'receipts' AND auth.role() = 'authenticated');
