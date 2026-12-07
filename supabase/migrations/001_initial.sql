-- TripSplit Production Schema & Hardened RLS Policies
-- Run in Supabase SQL Editor

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- ═══════════════════════════════════════
-- TRIPS
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS trips (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name               text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 120),
  origin             text NOT NULL CHECK (char_length(trim(origin)) BETWEEN 1 AND 120),
  destination        text NOT NULL CHECK (char_length(trim(destination)) BETWEEN 1 AND 120),
  start_date         date NOT NULL,
  end_date           date NOT NULL,
  currency           text NOT NULL DEFAULT 'INR' CHECK (char_length(currency) = 3),
  budget             numeric(12,2) CHECK (budget IS NULL OR budget >= 0),
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'closed')),
  join_code          text UNIQUE NOT NULL DEFAULT encode(gen_random_bytes(12), 'hex'),
  invite_secret_hash text,
  invite_expires_at  timestamptz DEFAULT (now() + interval '7 days'),
  invite_max_uses    integer NOT NULL DEFAULT 25 CHECK (invite_max_uses BETWEEN 1 AND 200),
  invite_uses        integer NOT NULL DEFAULT 0 CHECK (invite_uses >= 0),
  is_demo            boolean NOT NULL DEFAULT false,
  created_by         uuid REFERENCES auth.users(id),
  created_at         timestamptz DEFAULT now(),
  CHECK (end_date >= start_date)
);

-- ═══════════════════════════════════════
-- TRIP_MEMBERS
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS trip_members (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id       uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  user_id       uuid REFERENCES auth.users(id),
  display_name  text NOT NULL CHECK (char_length(trim(display_name)) BETWEEN 1 AND 80),
  role          text NOT NULL DEFAULT 'member' CHECK (role IN ('admin', 'member')),
  joined_at     timestamptz NOT NULL DEFAULT now(),
  left_at       timestamptz,
  UNIQUE(trip_id, user_id)
);

-- ═══════════════════════════════════════
-- JOIN ATTEMPTS (anti-brute-force lockout)
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS join_attempts (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id      uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  attempt_key  text NOT NULL,
  failed_count integer NOT NULL DEFAULT 0,
  locked_until timestamptz,
  updated_at   timestamptz DEFAULT now(),
  UNIQUE(user_id, attempt_key)
);

-- ═══════════════════════════════════════
-- STOPS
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
-- ACTIVITY_FEED & TRIP_MESSAGES
-- ═══════════════════════════════════════
CREATE TABLE IF NOT EXISTS activity_feed (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  trip_id     uuid NOT NULL REFERENCES trips(id) ON DELETE CASCADE,
  actor_name  text NOT NULL,
  event_type  text NOT NULL,
  payload     jsonb,
  created_at  timestamptz DEFAULT now()
);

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
-- INTEGRITY TRIGGERS (prevent cross-trip spoofing & admin lockout)
-- ═══════════════════════════════════════
CREATE OR REPLACE FUNCTION verify_expense_member_integrity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM trip_members
    WHERE id = NEW.paid_by AND trip_id = NEW.trip_id
  ) THEN
    RAISE EXCEPTION 'paid_by member does not belong to this trip';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_verify_expense_member ON expenses;
CREATE TRIGGER trg_verify_expense_member
  BEFORE INSERT OR UPDATE ON expenses
  FOR EACH ROW EXECUTE FUNCTION verify_expense_member_integrity();

CREATE OR REPLACE FUNCTION verify_split_member_integrity()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_trip_id uuid;
BEGIN
  SELECT trip_id INTO v_trip_id FROM expenses WHERE id = NEW.expense_id;
  IF NOT EXISTS (
    SELECT 1 FROM trip_members
    WHERE id = NEW.member_id AND trip_id = v_trip_id
  ) THEN
    RAISE EXCEPTION 'split member does not belong to this expense trip';
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_verify_split_member ON expense_splits;
CREATE TRIGGER trg_verify_split_member
  BEFORE INSERT OR UPDATE ON expense_splits
  FOR EACH ROW EXECUTE FUNCTION verify_split_member_integrity();

-- Prevent removing or demoting the original trip creator
CREATE OR REPLACE FUNCTION protect_trip_creator_role()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_creator uuid;
BEGIN
  SELECT created_by INTO v_creator FROM trips WHERE id = OLD.trip_id;
  IF OLD.user_id IS NOT NULL AND OLD.user_id = v_creator THEN
    IF TG_OP = 'DELETE' OR NEW.role <> 'admin' OR NEW.left_at IS NOT NULL THEN
      RAISE EXCEPTION 'Original trip creator cannot be demoted or removed';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_protect_trip_creator ON trip_members;
CREATE TRIGGER trg_protect_trip_creator
  BEFORE UPDATE OR DELETE ON trip_members
  FOR EACH ROW EXECUTE FUNCTION protect_trip_creator_role();

-- ═══════════════════════════════════════
-- RLS HELPER FUNCTIONS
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

-- Set or rotate invite secret code (admin only)
CREATE OR REPLACE FUNCTION set_trip_invite_secret(p_trip_id uuid, p_secret text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
BEGIN
  IF NOT is_trip_admin(p_trip_id) THEN
    RAISE EXCEPTION 'Admin privileges required';
  END IF;
  IF char_length(trim(p_secret)) < 4 THEN
    RAISE EXCEPTION 'Secret passcode must be at least 4 characters';
  END IF;
  UPDATE trips
  SET invite_secret_hash = crypt(trim(p_secret), gen_salt('bf')),
      invite_expires_at = now() + interval '7 days'
  WHERE id = p_trip_id;
END;
$$;

-- Secure join-by-code + secret RPC with brute-force lockout
CREATE OR REPLACE FUNCTION join_trip_by_code(
  p_code text,
  p_secret text,
  p_display_name text
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_trip trips%ROWTYPE;
  v_existing_id uuid;
  v_clean_name text;
  v_attempt join_attempts%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required';
  END IF;

  SELECT * INTO v_attempt FROM join_attempts
  WHERE user_id = auth.uid() AND attempt_key = 'global';

  IF FOUND AND v_attempt.locked_until IS NOT NULL AND v_attempt.locked_until > now() THEN
    RAISE EXCEPTION 'Too many failed join attempts. Try again later.';
  END IF;

  SELECT * INTO v_trip FROM trips
  WHERE lower(join_code) = lower(trim(p_code))
  LIMIT 1;

  IF NOT FOUND
     OR v_trip.status <> 'active'
     OR (v_trip.invite_expires_at IS NOT NULL AND v_trip.invite_expires_at < now())
     OR v_trip.invite_uses >= v_trip.invite_max_uses
     OR (v_trip.invite_secret_hash IS NOT NULL AND crypt(coalesce(trim(p_secret), ''), v_trip.invite_secret_hash) <> v_trip.invite_secret_hash)
  THEN
    INSERT INTO join_attempts (user_id, attempt_key, failed_count, locked_until, updated_at)
    VALUES (
      auth.uid(),
      'global',
      1,
      NULL,
      now()
    )
    ON CONFLICT (user_id, attempt_key) DO UPDATE
      SET failed_count = join_attempts.failed_count + 1,
          locked_until = CASE
            WHEN join_attempts.failed_count + 1 >= 5 THEN now() + interval '15 minutes'
            ELSE NULL
          END,
          updated_at = now();

    RAISE EXCEPTION 'Invalid, expired, or unauthorized invite credentials';
  END IF;

  DELETE FROM join_attempts WHERE user_id = auth.uid() AND attempt_key = 'global';

  SELECT id INTO v_existing_id FROM trip_members
  WHERE trip_id = v_trip.id AND user_id = auth.uid();

  IF FOUND THEN
    RETURN v_trip.id;
  END IF;

  v_clean_name := coalesce(nullif(trim(p_display_name), ''), 'Traveler');

  INSERT INTO trip_members (trip_id, user_id, display_name, role, joined_at)
  VALUES (v_trip.id, auth.uid(), left(v_clean_name, 80), 'member', now());

  UPDATE trips SET invite_uses = invite_uses + 1 WHERE id = v_trip.id;

  INSERT INTO activity_feed (trip_id, actor_name, event_type, payload)
  VALUES (v_trip.id, left(v_clean_name, 80), 'member_joined', jsonb_build_object('note', 'Joined via encrypted invite'));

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

ALTER TABLE join_attempts ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS join_attempts_none ON join_attempts;
CREATE POLICY join_attempts_none ON join_attempts FOR ALL USING (false);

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

-- ═══════════════════════════════════════
-- ROLE GRANTS (required for Supabase PostgREST)
-- ═══════════════════════════════════════
GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated;

GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.trips,
  public.trip_members,
  public.stops,
  public.expenses,
  public.expense_splits,
  public.activity_feed,
  public.trip_messages
TO authenticated;

GRANT SELECT ON
  public.trips,
  public.trip_members,
  public.stops,
  public.expenses,
  public.expense_splits,
  public.activity_feed,
  public.trip_messages
TO anon;

GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO authenticated;

GRANT EXECUTE ON FUNCTION
  public.is_trip_member(uuid),
  public.is_active_trip_member(uuid),
  public.is_trip_admin(uuid),
  public.is_trip_open(uuid),
  public.is_demo_trip(uuid),
  public.set_trip_invite_secret(uuid, text),
  public.join_trip_by_code(text, text, text)
TO authenticated;

GRANT EXECUTE ON FUNCTION public.is_demo_trip(uuid) TO anon;
