-- Fix trip_members INSERT/SELECT/UPDATE/DELETE RLS and creator bootstrap
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/wneqwzjvfxguwqpofjal/sql/new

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
  ) OR EXISTS (
    SELECT 1 FROM trips
    WHERE id = p_trip_id
      AND created_by = auth.uid()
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
  ) OR EXISTS (
    SELECT 1 FROM trips
    WHERE id = p_trip_id
      AND created_by = auth.uid()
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
  ) OR EXISTS (
    SELECT 1 FROM trips
    WHERE id = p_trip_id
      AND created_by = auth.uid()
  );
$$;

DROP POLICY IF EXISTS members_insert ON trip_members;
CREATE POLICY members_insert ON trip_members FOR INSERT
  WITH CHECK (
    is_trip_admin(trip_id)
    OR (
      is_active_trip_member(trip_id)
      AND is_trip_open(trip_id)
      AND user_id IS NULL
      AND role = 'member'
    )
    OR (
      user_id = auth.uid()
      AND EXISTS (SELECT 1 FROM trips t WHERE t.id = trip_id AND t.created_by = auth.uid())
    )
  );

GRANT EXECUTE ON FUNCTION
  public.is_trip_member(uuid),
  public.is_active_trip_member(uuid),
  public.is_trip_admin(uuid)
TO authenticated;

-- Ensure backend service_role / sb_secret_ admin operations can manage all public tables cleanly
GRANT USAGE ON SCHEMA public TO service_role;
GRANT ALL PRIVILEGES ON ALL TABLES IN SCHEMA public TO service_role;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO service_role;
GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO service_role;
