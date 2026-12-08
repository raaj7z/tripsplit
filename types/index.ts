export type TripStatus = "active" | "closed";
export type MemberRole = "admin" | "member";
export type TravelMode = "car" | "bus" | "train" | "flight" | "bike" | "walk";
export type ExpenseCategory =
  | "stay"
  | "food"
  | "transport"
  | "activities"
  | "shopping"
  | "other";
export type SplitType = "equal" | "exact";

export interface Trip {
  id: string;
  name: string;
  origin: string;
  destination: string;
  start_date: string;
  end_date: string;
  currency: string;
  budget: number | null;
  status: TripStatus;
  join_code: string;
  invite_display_code?: string | null;
  is_demo: boolean;
  created_by: string | null;
  created_at: string;
}

export interface TripMember {
  id: string;
  trip_id: string;
  user_id: string | null;
  display_name: string;
  role: MemberRole;
  joined_at: string;
  left_at: string | null;
}

export interface Stop {
  id: string;
  trip_id: string;
  name: string;
  lat: number | null;
  lng: number | null;
  position: number;
  arrival_at: string | null;
  departure_at: string | null;
  duration_hours: number | null;
  notes: string | null;
  travel_mode_from_prev: TravelMode | null;
}

export interface Expense {
  id: string;
  trip_id: string;
  title: string;
  amount: number;
  currency: string;
  amount_in_base: number;
  category: ExpenseCategory;
  expense_date: string;
  paid_by: string;
  split_type: SplitType;
  is_fixed_cost: boolean;
  notes: string | null;
  receipt_url: string | null;
  created_by: string | null;
  created_at: string;
}

export interface ExpenseSplit {
  id: string;
  expense_id: string;
  member_id: string;
  amount: number;
  override_eligible: boolean;
}

export interface ActivityFeedItem {
  id: string;
  trip_id: string;
  actor_name: string;
  event_type:
    | "expense_added"
    | "expense_edited"
    | "expense_deleted"
    | "stop_added"
    | "stop_updated"
    | "member_joined"
    | "member_left"
    | "trip_closed";
  payload: Record<string, unknown> | null;
  created_at: string;
}

export interface TripMessage {
  id: string;
  trip_id: string;
  sender_name: string;
  sender_type: "user" | "ai";
  content: string;
  expense_id: string | null;
  metadata: {
    title?: string;
    amount?: number;
    currency?: string;
    amount_in_base?: number;
    category?: ExpenseCategory;
    paid_by_name?: string;
    split_summary?: { name: string; amount: number }[];
  } | null;
  created_at: string;
}

export interface TripBundle {
  trip: Trip;
  members: TripMember[];
  stops: Stop[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  activity: ActivityFeedItem[];
  messages: TripMessage[];
}
