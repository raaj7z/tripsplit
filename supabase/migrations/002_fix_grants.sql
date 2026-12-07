-- Fix PostgreSQL schema, table, sequence, and function privileges for Supabase roles
-- Run this once in Supabase SQL Editor: https://supabase.com/dashboard/project/wneqwzjvfxguwqpofjal/sql/new

GRANT USAGE ON SCHEMA public TO anon, authenticated;
GRANT USAGE ON SCHEMA extensions TO anon, authenticated;

-- Authenticated users get table access (enforced row-by-row by RLS policies)
GRANT SELECT, INSERT, UPDATE, DELETE ON
  public.trips,
  public.trip_members,
  public.stops,
  public.expenses,
  public.expense_splits,
  public.activity_feed,
  public.trip_messages
TO authenticated;

-- Anon gets read-only table privilege (RLS restricts anon strictly to is_demo = true rows)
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
