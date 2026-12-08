-- Store & sync organizer's 4-5 letter invite code securely across devices for trip members
-- Run in Supabase SQL Editor: https://supabase.com/dashboard/project/wneqwzjvfxguwqpofjal/sql/new

ALTER TABLE trips
  ADD COLUMN IF NOT EXISTS invite_display_code text;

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
      invite_display_code = upper(trim(p_secret)),
      invite_expires_at = now() + interval '7 days'
  WHERE id = p_trip_id;
END;
$$;

CREATE OR REPLACE FUNCTION get_trip_invite_code(p_trip_id uuid)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
STABLE
AS $$
DECLARE
  v_code text;
BEGIN
  IF NOT is_trip_member(p_trip_id) THEN
    RAISE EXCEPTION 'Trip membership required';
  END IF;
  SELECT invite_display_code INTO v_code
  FROM trips
  WHERE id = p_trip_id;
  RETURN v_code;
END;
$$;

GRANT EXECUTE ON FUNCTION
  public.set_trip_invite_secret(uuid, text),
  public.get_trip_invite_code(uuid)
TO authenticated, service_role;
