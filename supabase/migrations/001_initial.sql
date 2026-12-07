-- TripSplit Production Schema & Hardened RLS Policies
-- Run in Supabase SQL Editor

-- ═══════════════════════════════════════
-- TRIPS
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS trips (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name          text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  origin        text NOT NULL CHECK (char_length(trim(origin)) BETWEEN 1 AND 120),
  destination   text NOT NULL CHECK (char_length(trim(destination)) BETWEEN 1 AND 120),
  start_date    date NOT NULL,
  end_date      date NOT NULL,
  currency      text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  budget        numeric(12,2) CHECK (budget IS NULL OR budget >= 0),
  status        text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  join_code     text UNIQUE NOT NULL DEFAULT substr(md5(random()::text),1,8),
  is_demo       boolean NOT NULL DEFAULT false,
  created_by    uuid REFERENCES auth.users(id),
  created_at    timestamptz DEFAULT now(),
  CHECK (end_date >= start_date)
);

-- ═══════════════════════════════════════
-- TRIP_MEMBERS
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS trip_members (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id       uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id       uuid REFERENCES auth.users(id),   -- null for guest/demo members
  display_name  text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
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
  name                  text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 160),
  lat                   numeric,
  lng                   numeric,
  position              integer NOT NULL CHECK (position >= 0),
  arrival_at            timestamptz,
  departure_at          timestamptz,
  duration_hours        numeric CHECK (duration_hours IS NULL OR duration_hours >= 0),
  notes                 text,
  travel_mode_from_prev text DEFAULT 'car' CHECK (travel_mode_from_prev IN ('car','bus','train','flight','bike','walk') OR travel_mode_from_prev IS NULL)
);

-- ═══════════════════════════════════════
-- EXPENSES
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS expenses (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id         uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  title           text NOT NULL CHECK (char_length(trim(title)) BETWEEN 1 AND 160),
  amount          numeric(12,2) NOT NULL CHECK (amount > 0),
  currency        text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  amount_in_base  numeric(12,2) NOT NULL CHECK (amount_in_base > 0),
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
  amount              numeric(12,2) NOT NULL CHECK (amount >= 0),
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
-- TRIP_MESSAGES (shared trip chat + AI expense actions)
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS trip_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  sender_name text NOT NULL CHECK (char_length(trim(sender_name)) BETWEEN 1 AND 80),
  sender_type text NOT NULL DEFAULT 'user' CHECK (sender_type IN ('user', 'ai')),
  content     text NOT NULL CHECK (char_length(trim(content)) BETWEEN 1 AND 2000),
  expense_id  uuid REFERENCES expenses(id) ON DELETE SET NULL,
  metadata    jsonb,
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
      AND left_at IS NULL
  );
$$;

CREATE OR REPLACE FUNCTION is_trip_open(p_trip_id uuid)
RETURNS boolean
LANGUAGE sql
SECURITY DEFINER
STABLE
AS $$
  SELECT EXISTS (
    SELECT 1 FROM trips
    WHERE id = p_trip_id
      AND status = 'active'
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

-- Secure join-by-code RPC: enforces auth, active trip, and non-admin member role
CREATE OR REPLACE FUNCTION join_trip_by_code(p_code text, p_display_name text)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_trip trips%ROWTYPE;
  v_existing_id uuid;
  v_clean_name text;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_trip FROM trips WHERE lower(join_code) = lower(trim(p_code)) LIMIT 1;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Invalid join code';
  END IF;

  IF v_trip.status <> 'active' THEN
    RAISE EXCEPTION 'This trip is already closed';
  END IF;

  SELECT id INTO v_existing_id FROM trip_members
  WHERE trip_id = v_trip.id AND user_id = auth.uid();

  IF FOUND THEN
    RETURN v_trip.id;
  END IF;

  v_clean_name := coalesce(nullif(trim(p_display_name), ''), 'Traveler');

  INSERT INTO trip_members (trip_id, user_id, display_name, role, joined_at)
  VALUES (v_trip.id, auth.uid(), left(v_clean_name, 80), 'member', now());

  INSERT INTO activity_feed (trip_id, actor_name, event_type, payload)
  VALUES (v_trip.id, left(v_clean_name, 80), 'member_joined', jsonb_build_object('note', 'Joined via invite link'));

  RETURN v_trip.id;
END;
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
  WITH CHECK (auth.uid() IS NOT NULL AND created_by = auth.uid() AND is_demo = false);
DROP POLICY IF EXISTS trips_update ON trips;
CREATE POLICY trips_update ON trips FOR UPDATE
  USING (is_trip_admin(id))
  WITH CHECK (is_trip_admin(id) AND is_demo = false);
DROP POLICY IF EXISTS trips_delete ON trips;
CREATE POLICY trips_delete ON trips FOR DELETE
  USING (is_trip_admin(id) AND is_demo = false);

ALTER TABLE trip_members ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS members_select ON trip_members;
CREATE POLICY members_select ON trip_members FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS members_insert ON trip_members;
CREATE POLICY members_insert ON trip_members FOR INSERT
  WITH CHECK (
    is_trip_admin(trip_id)
    OR (
      user_id = auth.uid()
      AND role = 'admin'
      AND EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_id AND t.created_by = auth.uid())
      AND NOT EXISTS (SELECT 1 FROM trip_members tm WHERE tm.trip_id = trip_id)
    )
  );
DROP POLICY IF EXISTS members_update ON trip_members;
CREATE POLICY members_update ON trip_members FOR UPDATE
  USING (is_trip_admin(trip_id))
  WITH CHECK (is_trip_admin(trip_id));
DROP POLICY IF EXISTS members_delete ON trip_members;
CREATE POLICY members_delete ON trip_members FOR DELETE
  USING (is_trip_admin(trip_id));

ALTER TABLE stops ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS stops_select ON stops;
CREATE POLICY stops_select ON stops FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS stops_write ON stops;
CREATE POLICY stops_write ON stops FOR ALL
  USING (is_active_trip_member(trip_id) AND is_trip_open(trip_id))
  WITH CHECK (is_active_trip_member(trip_id) AND is_trip_open(trip_id));

ALTER TABLE expenses ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS expenses_select ON expenses;
CREATE POLICY expenses_select ON expenses FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS expenses_write ON expenses;
CREATE POLICY expenses_write ON expenses FOR ALL
  USING (is_active_trip_member(trip_id) AND is_trip_open(trip_id))
  WITH CHECK (is_active_trip_member(trip_id) AND is_trip_open(trip_id));

ALTER TABLE expense_splits ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS splits_select ON expense_splits;
CREATE POLICY splits_select ON expense_splits FOR SELECT
  USING (expense_id IN (
    SELECT id FROM expenses WHERE is_trip_member(trip_id) OR is_demo_trip(trip_id)
  ));
DROP POLICY IF EXISTS splits_write ON expense_splits;
CREATE POLICY splits_write ON expense_splits FOR ALL
  USING (expense_id IN (
    SELECT id FROM expenses WHERE is_active_trip_member(trip_id) AND is_trip_open(trip_id)
  ))
  WITH CHECK (expense_id IN (
    SELECT id FROM expenses WHERE is_active_trip_member(trip_id) AND is_trip_open(trip_id)
  ));

ALTER TABLE activity_feed ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS feed_select ON activity_feed;
CREATE POLICY feed_select ON activity_feed FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS feed_insert ON activity_feed;
CREATE POLICY feed_insert ON activity_feed FOR INSERT
  WITH CHECK (is_active_trip_member(trip_id));

ALTER TABLE trip_messages ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS messages_select ON trip_messages;
CREATE POLICY messages_select ON trip_messages FOR SELECT
  USING (is_trip_member(trip_id) OR is_demo_trip(trip_id));
DROP POLICY IF EXISTS messages_insert ON trip_messages;
CREATE POLICY messages_insert ON trip_messages FOR INSERT
  WITH CHECK (is_active_trip_member(trip_id));

-- ═══════════════════════════════════════
-- REALTIME PUBLICATION
-- ═══════════════════════════════════════
ALTER PUBLICATION supabase_realtime ADD TABLE expenses, expense_splits, stops, trip_members, activity_feed, trip_messages;

-- ═══════════════════════════════════════
-- STORAGE BUCKET FOR RECEIPTS
-- ═══════════════════════════════════════
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('receipts', 'receipts', true, 5242880, ARRAY['image/jpeg','image/png','image/webp','image/gif'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS receipts_public_read ON storage.objects;
CREATE POLICY receipts_public_read ON storage.objects FOR SELECT
  USING (bucket_id = 'receipts');

DROP POLICY IF EXISTS receipts_auth_upload ON storage.objects;
CREATE POLICY receipts_auth_upload ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'receipts' AND auth.role() = 'authenticated');
