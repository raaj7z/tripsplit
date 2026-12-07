-- Seed Demo Trip: Rajasthan Royal Circuit
-- Run after 001_initial.sql in Supabase SQL Editor

DO $$
DECLARE
  v_trip_id uuid := '11111111-1111-1111-1111-111111111111';
  v_aman uuid := '22222222-2222-2222-2222-222222222201';
  v_riya uuid := '22222222-2222-2222-2222-222222222202';
  v_karan uuid := '22222222-2222-2222-2222-222222222203';
  v_neha uuid := '22222222-2222-2222-2222-222222222204';
  v_e1 uuid := '33333333-3333-3333-3333-333333333301';
  v_e2 uuid := '33333333-3333-3333-3333-333333333302';
  v_e3 uuid := '33333333-3333-3333-3333-333333333303';
  v_e4 uuid := '33333333-3333-3333-3333-333333333304';
  v_e5 uuid := '33333333-3333-3333-3333-333333333305';
  v_e6 uuid := '33333333-3333-3333-3333-333333333306';
BEGIN
  INSERT INTO trips (id, name, origin, destination, start_date, end_date, currency, budget, status, join_code, is_demo)
  VALUES (v_trip_id, 'Rajasthan Royal Circuit', 'New Delhi', 'Udaipur', '2026-12-01', '2026-12-05', 'INR', 25000, 'active', 'RAJ2026X', true)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO trip_members (id, trip_id, display_name, role, joined_at) VALUES
    (v_aman, v_trip_id, 'Aman', 'admin', '2026-12-01T08:00:00Z'),
    (v_riya, v_trip_id, 'Riya', 'member', '2026-12-01T08:30:00Z'),
    (v_karan, v_trip_id, 'Karan', 'member', '2026-12-01T09:00:00Z'),
    (v_neha, v_trip_id, 'Neha', 'member', '2026-12-04T10:00:00Z')
  ON CONFLICT DO NOTHING;

  INSERT INTO stops (trip_id, name, lat, lng, position, duration_hours, notes, travel_mode_from_prev) VALUES
    (v_trip_id, 'New Delhi', 28.6139, 77.2090, 0, 2, 'Meet at New Delhi Railway Station', NULL),
    (v_trip_id, 'Jaipur', 26.9124, 75.7873, 1, 28, 'Amer Fort & Chokhi Dhani', 'train'),
    (v_trip_id, 'Ajmer', 26.4499, 74.6399, 2, 14, 'Ana Sagar Lake', 'bus'),
    (v_trip_id, 'Pushkar', 26.4897, 74.5511, 3, 24, 'Scooter ride & Savitri temple', 'bike'),
    (v_trip_id, 'Udaipur', 24.5854, 73.7125, 4, 27, 'Neha joins on Day 4; Lake Pichola', 'car')
  ON CONFLICT DO NOTHING;

  INSERT INTO expenses (id, trip_id, title, amount, currency, amount_in_base, category, expense_date, paid_by, split_type, is_fixed_cost) VALUES
    (v_e1, v_trip_id, 'Shatabdi Express Tickets', 3600, 'INR', 3600, 'transport', '2026-12-01', v_aman, 'equal', true),
    (v_e2, v_trip_id, 'Jaipur Heritage Haveli', 5400, 'INR', 5400, 'stay', '2026-12-01', v_riya, 'equal', true),
    (v_e3, v_trip_id, 'Chokhi Dhani Dinner', 2100, 'INR', 2100, 'food', '2026-12-02', v_karan, 'equal', false),
    (v_e4, v_trip_id, 'Pushkar Scooter Rental', 1200, 'INR', 1200, 'transport', '2026-12-03', v_karan, 'equal', false),
    (v_e5, v_trip_id, 'Udaipur Lakeview Resort', 4800, 'INR', 4800, 'stay', '2026-12-04', v_aman, 'equal', false),
    (v_e6, v_trip_id, 'Lake Pichola Boat Ride', 1000, 'INR', 1000, 'activities', '2026-12-04', v_neha, 'equal', false)
  ON CONFLICT (id) DO NOTHING;

  INSERT INTO expense_splits (expense_id, member_id, amount) VALUES
    (v_e1, v_aman, 1200), (v_e1, v_riya, 1200), (v_e1, v_karan, 1200),
    (v_e2, v_aman, 1800), (v_e2, v_riya, 1800), (v_e2, v_karan, 1800),
    (v_e3, v_aman, 700),  (v_e3, v_riya, 700),  (v_e3, v_karan, 700),
    (v_e4, v_aman, 400),  (v_e4, v_riya, 400),  (v_e4, v_karan, 400),
    (v_e5, v_aman, 1200), (v_e5, v_riya, 1200), (v_e5, v_karan, 1200), (v_e5, v_neha, 1200),
    (v_e6, v_aman, 250),  (v_e6, v_riya, 250),  (v_e6, v_karan, 250),  (v_e6, v_neha, 250)
  ON CONFLICT DO NOTHING;
END $$;
