import { createClient } from "@/lib/supabase/client";
import { createInitialDemoBundle, DEMO_TRIP_ID } from "@/lib/demo-data";
import { enqueueOfflineExpense } from "@/lib/offline-queue";
import type {
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  MemberRole,
  SplitType,
  Stop,
  TravelMode,
  Trip,
  TripBundle,
  TripMember,
  TripMessage,
} from "@/types";

const DEMO_STORAGE_KEY = "tripsplit_demo_rajasthan_v1";
const DEMO_HIDDEN_KEY = "tripsplit_demo_disabled_v1";

export function isDemoHidden(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(DEMO_HIDDEN_KEY) === "1";
  } catch {
    return false;
  }
}

export function setDemoHidden(hidden: boolean): void {
  if (typeof window === "undefined") return;
  try {
    if (hidden) {
      localStorage.setItem(DEMO_HIDDEN_KEY, "1");
      localStorage.removeItem(DEMO_STORAGE_KEY);
    } else {
      localStorage.removeItem(DEMO_HIDDEN_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearDemoBundle(): void {
  setDemoHidden(true);
}

function loadDemoBundle(): TripBundle {
  if (typeof window === "undefined") return createInitialDemoBundle();
  try {
    const raw = localStorage.getItem(DEMO_STORAGE_KEY);
    if (raw) {
      return JSON.parse(raw) as TripBundle;
    }
  } catch {
    // ignore storage errors
  }
  const initial = createInitialDemoBundle();
  saveDemoBundle(initial);
  return initial;
}

function saveDemoBundle(bundle: TripBundle): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(DEMO_STORAGE_KEY, JSON.stringify(bundle));
  } catch {
    // ignore quota errors
  }
}

export function resetDemoBundle(): TripBundle {
  setDemoHidden(false);
  const fresh = createInitialDemoBundle();
  saveDemoBundle(fresh);
  return fresh;
}

export function isDemoTripId(tripId: string): boolean {
  return tripId === DEMO_TRIP_ID;
}

export async function fetchTripPreviewByToken(
  tokenOrCode: string
): Promise<TripBundle | null> {
  const cleaned = tokenOrCode.trim();
  if (!cleaned) return null;

  if (cleaned.toUpperCase() === "RAJ2026X") {
    return loadDemoBundle();
  }

  try {
    const res = await fetch("/api/invite-token", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "preview",
        encryptedToken: cleaned,
      }),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as {
      valid?: boolean;
      bundle?: TripBundle;
    };
    return data.valid && data.bundle ? data.bundle : null;
  } catch {
    return null;
  }
}

export async function fetchTripBundle(
  tripId: string,
  inviteToken?: string
): Promise<TripBundle> {
  const supabase = createClient();
  if (isDemoTripId(tripId) || !supabase) {
    return loadDemoBundle();
  }

  const [tripRes, membersRes, stopsRes, expensesRes, feedRes, messagesRes] =
    await Promise.all([
      supabase.from("trips").select("*").eq("id", tripId).single(),
      supabase.from("trip_members").select("*").eq("trip_id", tripId).order("joined_at", { ascending: true }),
      supabase.from("stops").select("*").eq("trip_id", tripId).order("position", { ascending: true }),
      supabase.from("expenses").select("*").eq("trip_id", tripId).order("expense_date", { ascending: false }).order("created_at", { ascending: false }),
      supabase.from("activity_feed").select("*").eq("trip_id", tripId).order("created_at", { ascending: false }).limit(20),
      supabase.from("trip_messages").select("*").eq("trip_id", tripId).order("created_at", { ascending: true }).limit(100),
    ]);

  if (tripRes.error || !tripRes.data) {
    if (inviteToken) {
      const previewBundle = await fetchTripPreviewByToken(inviteToken);
      if (previewBundle && previewBundle.trip.id === tripId) {
        return previewBundle;
      }
    }
    throw new Error(tripRes.error?.message ?? "Trip not found");
  }

  const expenses = (expensesRes.data ?? []) as Expense[];
  const expenseIds = expenses.map((e) => e.id);
  let splits: ExpenseSplit[] = [];
  if (expenseIds.length > 0) {
    const splitsRes = await supabase
      .from("expense_splits")
      .select("*")
      .in("expense_id", expenseIds);
    splits = (splitsRes.data ?? []) as ExpenseSplit[];
  }

  return {
    trip: tripRes.data as Trip,
    members: (membersRes.data ?? []) as TripMember[],
    stops: (stopsRes.data ?? []) as Stop[],
    expenses,
    splits,
    activity: feedRes.data ?? [],
    messages: (messagesRes.data ?? []) as TripMessage[],
  };
}

export async function addTripMember(
  tripId: string,
  input: { displayName: string; role?: MemberRole; joinedAt?: string }
): Promise<TripMember> {
  const supabase = createClient();
  const joinedAt = input.joinedAt ?? new Date().toISOString();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    const member: TripMember = {
      id: `m-${Date.now()}`,
      trip_id: tripId,
      user_id: null,
      display_name: input.displayName.trim(),
      role: input.role ?? "member",
      joined_at: joinedAt,
      left_at: null,
    };
    bundle.members.push(member);
    saveDemoBundle(bundle);
    return member;
  }

  // Ensure signed-in creator has a membership row if older trip skipped it
  try {
    const { data: authData } = await supabase.auth.getUser();
    const uid = authData?.user?.id;
    if (uid) {
      const { data: myRows } = await supabase
        .from("trip_members")
        .select("id")
        .eq("trip_id", tripId)
        .eq("user_id", uid)
        .limit(1);
      if (!myRows || myRows.length === 0) {
        const creatorName =
          (authData.user?.user_metadata?.display_name as string | undefined) ||
          authData.user?.email?.split("@")[0] ||
          "Trip Organizer";
        await supabase.from("trip_members").insert({
          trip_id: tripId,
          user_id: uid,
          display_name: creatorName,
          role: "admin",
          joined_at: joinedAt,
        });
      }
    }
  } catch {
    // non-fatal precheck
  }

  const { data, error } = await supabase
    .from("trip_members")
    .insert({
      trip_id: tripId,
      display_name: input.displayName.trim(),
      role: input.role ?? "member",
      joined_at: joinedAt,
    })
    .select("*")
    .single();
  if (error || !data) {
    const msg = error?.message ?? "Failed to add member";
    if (msg.toLowerCase().includes("row-level security")) {
      throw new Error(
        "Permission blocked by Supabase RLS on trip_members. Run supabase/migrations/003_fix_rls_and_admin.sql in Supabase SQL Editor, or ensure you are a trip organizer."
      );
    }
    throw new Error(msg);
  }
  return data as TripMember;
}

export async function removeTripMember(
  tripId: string,
  memberId: string
): Promise<void> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    bundle.members = bundle.members.filter((m) => m.id !== memberId);
    saveDemoBundle(bundle);
    return;
  }

  const { error } = await supabase
    .from("trip_members")
    .delete()
    .eq("id", memberId)
    .eq("trip_id", tripId);
  if (error) throw new Error(error.message);
}

export async function setMemberLeftStatus(
  tripId: string,
  memberId: string,
  left: boolean
): Promise<void> {
  const supabase = createClient();
  const leftAt = left ? new Date().toISOString() : null;

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    bundle.members = bundle.members.map((m) =>
      m.id === memberId ? { ...m, left_at: leftAt } : m
    );
    saveDemoBundle(bundle);
    return;
  }

  const { error } = await supabase
    .from("trip_members")
    .update({ left_at: leftAt })
    .eq("id", memberId);
  if (error) throw new Error(error.message);
}

export async function setMemberRole(
  tripId: string,
  memberId: string,
  role: MemberRole
): Promise<void> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    bundle.members = bundle.members.map((m) =>
      m.id === memberId ? { ...m, role } : m
    );
    saveDemoBundle(bundle);
    return;
  }

  const { error } = await supabase
    .from("trip_members")
    .update({ role })
    .eq("id", memberId);
  if (error) throw new Error(error.message);
}

async function geocodeStopCoords(
  place: string
): Promise<{ lat: number; lng: number } | null> {
  const q = place.trim();
  if (q.length < 2 || typeof fetch === "undefined") return null;
  try {
    const res = await fetch(
      `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&limit=1`
    );
    if (res.ok) {
      const json = (await res.json()) as {
        features?: { geometry?: { coordinates?: [number, number] } }[];
      };
      const coords = json.features?.[0]?.geometry?.coordinates;
      if (coords && Number.isFinite(coords[1]) && Number.isFinite(coords[0])) {
        return { lat: coords[1], lng: coords[0] };
      }
    }
  } catch {
    // fallback to nominatim
  }
  try {
    const res = await fetch(
      `https://nominatim.openstreetmap.org/search?q=${encodeURIComponent(q)}&format=json&limit=1`
    );
    if (res.ok) {
      const data = (await res.json()) as { lat: string; lon: string }[];
      if (data[0]) {
        return { lat: Number(data[0].lat), lng: Number(data[0].lon) };
      }
    }
  } catch {
    // ignore geocode failure
  }
  return null;
}

export async function addOrInsertStop(
  tripId: string,
  input: {
    name: string;
    lat: number | null;
    lng: number | null;
    arrival_at: string | null;
    departure_at: string | null;
    duration_hours: number | null;
    notes: string | null;
    travel_mode_from_prev: TravelMode | null;
  },
  insertAfterPosition?: number
): Promise<void> {
  const supabase = createClient();
  let resolvedLat = input.lat;
  let resolvedLng = input.lng;
  if (resolvedLat === null || resolvedLng === null) {
    const coords = await geocodeStopCoords(input.name);
    if (coords) {
      resolvedLat = coords.lat;
      resolvedLng = coords.lng;
    }
  }

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    const sorted = [...bundle.stops].sort((a, b) => a.position - b.position);
    const targetPos =
      insertAfterPosition !== undefined ? insertAfterPosition + 1 : sorted.length;
    const shifted = sorted.map((s) =>
      s.position >= targetPos ? { ...s, position: s.position + 1 } : s
    );
    const newStop: Stop = {
      id: `s-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
      trip_id: tripId,
      name: input.name.trim(),
      lat: resolvedLat,
      lng: resolvedLng,
      position: targetPos,
      arrival_at: input.arrival_at,
      departure_at: input.departure_at,
      duration_hours: input.duration_hours,
      notes: input.notes,
      travel_mode_from_prev: targetPos === 0 ? null : input.travel_mode_from_prev ?? "car",
    };
    bundle.stops = [...shifted, newStop].sort((a, b) => a.position - b.position);
    saveDemoBundle(bundle);
    return;
  }

  const { data: existing, error: existingErr } = await supabase
    .from("stops")
    .select("id, position")
    .eq("trip_id", tripId)
    .order("position", { ascending: true });

  if (existingErr) throw new Error(existingErr.message);

  const list = (existing ?? []) as { id: string; position: number }[];
  const targetPos =
    insertAfterPosition !== undefined ? insertAfterPosition + 1 : list.length;

  // Shift downstream stops in reverse order to preserve ordering
  const toShift = list.filter((s) => s.position >= targetPos).reverse();
  for (const s of toShift) {
    const { error: shiftErr } = await supabase
      .from("stops")
      .update({ position: s.position + 1 })
      .eq("id", s.id);
    if (shiftErr) throw new Error(shiftErr.message);
  }

  const { error } = await supabase.from("stops").insert({
    trip_id: tripId,
    name: input.name.trim(),
    lat: resolvedLat,
    lng: resolvedLng,
    position: targetPos,
    arrival_at: input.arrival_at,
    departure_at: input.departure_at,
    duration_hours: input.duration_hours,
    notes: input.notes,
    travel_mode_from_prev: targetPos === 0 ? null : input.travel_mode_from_prev ?? "car",
  });
  if (error) throw new Error(error.message);
}

export async function updateStop(
  tripId: string,
  stopId: string,
  patch: Partial<Stop>
): Promise<void> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    bundle.stops = bundle.stops.map((s) => (s.id === stopId ? { ...s, ...patch } : s));
    saveDemoBundle(bundle);
    return;
  }

  const { error } = await supabase.from("stops").update(patch).eq("id", stopId);
  if (error) throw new Error(error.message);
}

export async function deleteStop(tripId: string, stopId: string): Promise<void> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    const remaining = bundle.stops
      .filter((s) => s.id !== stopId)
      .sort((a, b) => a.position - b.position)
      .map((s, idx) => ({
        ...s,
        position: idx,
        travel_mode_from_prev: idx === 0 ? null : s.travel_mode_from_prev ?? "car",
      }));
    bundle.stops = remaining;
    saveDemoBundle(bundle);
    return;
  }

  const { error } = await supabase.from("stops").delete().eq("id", stopId);
  if (error) throw new Error(error.message);

  const { data: remaining } = await supabase
    .from("stops")
    .select("id, position, travel_mode_from_prev")
    .eq("trip_id", tripId)
    .order("position", { ascending: true });

  const list = (remaining ?? []) as Stop[];
  for (let idx = 0; idx < list.length; idx++) {
    await supabase
      .from("stops")
      .update({
        position: idx,
        travel_mode_from_prev: idx === 0 ? null : list[idx].travel_mode_from_prev ?? "car",
      })
      .eq("id", list[idx].id);
  }
}

export async function reorderStop(
  tripId: string,
  stopId: string,
  direction: "up" | "down"
): Promise<void> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    const sorted = [...bundle.stops].sort((a, b) => a.position - b.position);
    const idx = sorted.findIndex((s) => s.id === stopId);
    const swapIdx = direction === "up" ? idx - 1 : idx + 1;
    if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
    [sorted[idx], sorted[swapIdx]] = [sorted[swapIdx], sorted[idx]];
    bundle.stops = sorted.map((s, pos) => ({
      ...s,
      position: pos,
      travel_mode_from_prev: pos === 0 ? null : s.travel_mode_from_prev ?? "car",
    }));
    saveDemoBundle(bundle);
    return;
  }

  const { data } = await supabase
    .from("stops")
    .select("*")
    .eq("trip_id", tripId)
    .order("position", { ascending: true });
  const sorted = (data ?? []) as Stop[];
  const idx = sorted.findIndex((s) => s.id === stopId);
  const swapIdx = direction === "up" ? idx - 1 : idx + 1;
  if (idx < 0 || swapIdx < 0 || swapIdx >= sorted.length) return;
  [sorted[idx], sorted[swapIdx]] = [sorted[swapIdx], sorted[idx]];

  for (let pos = 0; pos < sorted.length; pos++) {
    await supabase
      .from("stops")
      .update({
        position: pos,
        travel_mode_from_prev: pos === 0 ? null : sorted[pos].travel_mode_from_prev ?? "car",
      })
      .eq("id", sorted[pos].id);
  }
}

const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;
const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);

export function validateReceiptFile(file: File): string | null {
  if (!ALLOWED_IMAGE_TYPES.has(file.type)) {
    return "Receipt must be a JPEG, PNG, WebP, or GIF image.";
  }
  if (file.size > MAX_RECEIPT_BYTES) {
    return "Receipt file size must be 5 MB or smaller.";
  }
  return null;
}

export async function createExpense(
  tripId: string,
  input: {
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
    splits: { member_id: string; amount: number; override_eligible: boolean }[];
    receiptFile?: File | null;
  }
): Promise<{ queuedOffline: boolean; expenseId: string | null }> {
  const supabase = createClient();

  let receiptUrl: string | null = null;
  if (input.receiptFile) {
    const fileErr = validateReceiptFile(input.receiptFile);
    if (fileErr) throw new Error(fileErr);
  }

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    const expId = `e-${Date.now()}`;
    if (input.receiptFile) {
      receiptUrl = await fileToDataUrl(input.receiptFile);
    }
    const expense: Expense = {
      id: expId,
      trip_id: tripId,
      title: input.title.trim(),
      amount: input.amount,
      currency: input.currency,
      amount_in_base: input.amount_in_base,
      category: input.category,
      expense_date: input.expense_date,
      paid_by: input.paid_by,
      split_type: input.split_type,
      is_fixed_cost: input.is_fixed_cost,
      notes: input.notes,
      receipt_url: receiptUrl,
      created_by: null,
      created_at: new Date().toISOString(),
    };
    const splitRows: ExpenseSplit[] = input.splits.map((s) => ({
      id: `${expId}-${s.member_id}`,
      expense_id: expId,
      member_id: s.member_id,
      amount: s.amount,
      override_eligible: s.override_eligible,
    }));
    bundle.expenses.unshift(expense);
    bundle.splits.push(...splitRows);
    saveDemoBundle(bundle);
    return { queuedOffline: false, expenseId: expId };
  }

  // Offline queueing when disconnected
  if (typeof navigator !== "undefined" && !navigator.onLine) {
    await enqueueOfflineExpense({
      id: `offline-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      trip_id: tripId,
      title: input.title.trim(),
      amount: input.amount,
      currency: input.currency,
      amount_in_base: input.amount_in_base,
      category: input.category,
      expense_date: input.expense_date,
      paid_by: input.paid_by,
      split_type: input.split_type,
      is_fixed_cost: input.is_fixed_cost,
      notes: input.notes,
      splits: input.splits,
      queued_at: new Date().toISOString(),
    });
    return { queuedOffline: true, expenseId: null };
  }

  if (input.receiptFile) {
    const ext = (input.receiptFile.name.split(".").pop() ?? "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const path = `${tripId}/${Date.now()}.${ext || "jpg"}`;
    const { error: uploadErr } = await supabase.storage
      .from("receipts")
      .upload(path, input.receiptFile, { contentType: input.receiptFile.type });
    if (!uploadErr) {
      const { data: pub } = supabase.storage.from("receipts").getPublicUrl(path);
      receiptUrl = pub.publicUrl;
    }
  }

  const { data: exp, error } = await supabase
    .from("expenses")
    .insert({
      trip_id: tripId,
      title: input.title.trim(),
      amount: input.amount,
      currency: input.currency,
      amount_in_base: input.amount_in_base,
      category: input.category,
      expense_date: input.expense_date,
      paid_by: input.paid_by,
      split_type: input.split_type,
      is_fixed_cost: input.is_fixed_cost,
      notes: input.notes,
      receipt_url: receiptUrl,
    })
    .select("id")
    .single();

  if (error || !exp) throw new Error(error?.message ?? "Failed to save expense");

  if (input.splits.length > 0) {
    const { error: splitErr } = await supabase.from("expense_splits").insert(
      input.splits.map((s) => ({
        expense_id: exp.id,
        member_id: s.member_id,
        amount: s.amount,
        override_eligible: s.override_eligible,
      }))
    );
    if (splitErr) throw new Error(splitErr.message);
  }

  return { queuedOffline: false, expenseId: exp.id as string };
}

export async function updateExpense(
  tripId: string,
  expenseId: string,
  input: {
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
    existingReceiptUrl?: string | null;
    splits: { member_id: string; amount: number; override_eligible: boolean }[];
    receiptFile?: File | null;
  }
): Promise<void> {
  const supabase = createClient();

  let receiptUrl: string | null = input.existingReceiptUrl ?? null;
  if (input.receiptFile) {
    const fileErr = validateReceiptFile(input.receiptFile);
    if (fileErr) throw new Error(fileErr);
  }

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    if (input.receiptFile) {
      receiptUrl = await fileToDataUrl(input.receiptFile);
    }
    bundle.expenses = bundle.expenses.map((e) =>
      e.id === expenseId
        ? {
            ...e,
            title: input.title.trim(),
            amount: input.amount,
            currency: input.currency,
            amount_in_base: input.amount_in_base,
            category: input.category,
            expense_date: input.expense_date,
            paid_by: input.paid_by,
            split_type: input.split_type,
            is_fixed_cost: input.is_fixed_cost,
            notes: input.notes,
            receipt_url: receiptUrl,
          }
        : e
    );
    bundle.splits = [
      ...bundle.splits.filter((s) => s.expense_id !== expenseId),
      ...input.splits.map((s) => ({
        id: `${expenseId}-${s.member_id}`,
        expense_id: expenseId,
        member_id: s.member_id,
        amount: s.amount,
        override_eligible: s.override_eligible,
      })),
    ];
    saveDemoBundle(bundle);
    return;
  }

  if (input.receiptFile) {
    const ext = (input.receiptFile.name.split(".").pop() ?? "jpg")
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "");
    const path = `${tripId}/${Date.now()}.${ext || "jpg"}`;
    const { error: uploadErr } = await supabase.storage
      .from("receipts")
      .upload(path, input.receiptFile, { contentType: input.receiptFile.type });
    if (!uploadErr) {
      const { data: pub } = supabase.storage.from("receipts").getPublicUrl(path);
      receiptUrl = pub.publicUrl;
    }
  }

  const { error } = await supabase
    .from("expenses")
    .update({
      title: input.title.trim(),
      amount: input.amount,
      currency: input.currency,
      amount_in_base: input.amount_in_base,
      category: input.category,
      expense_date: input.expense_date,
      paid_by: input.paid_by,
      split_type: input.split_type,
      is_fixed_cost: input.is_fixed_cost,
      notes: input.notes,
      receipt_url: receiptUrl,
    })
    .eq("id", expenseId);

  if (error) throw new Error(error.message);

  await supabase.from("expense_splits").delete().eq("expense_id", expenseId);
  if (input.splits.length > 0) {
    const { error: splitErr } = await supabase.from("expense_splits").insert(
      input.splits.map((s) => ({
        expense_id: expenseId,
        member_id: s.member_id,
        amount: s.amount,
        override_eligible: s.override_eligible,
      }))
    );
    if (splitErr) throw new Error(splitErr.message);
  }
}

export async function deleteExpense(tripId: string, expenseId: string): Promise<void> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    bundle.expenses = bundle.expenses.filter((e) => e.id !== expenseId);
    bundle.splits = bundle.splits.filter((s) => s.expense_id !== expenseId);
    saveDemoBundle(bundle);
    return;
  }

  const { error } = await supabase.from("expenses").delete().eq("id", expenseId);
  if (error) throw new Error(error.message);
}

export async function updateTripStatus(
  tripId: string,
  status: "active" | "closed"
): Promise<void> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    bundle.trip = { ...bundle.trip, status };
    saveDemoBundle(bundle);
    return;
  }

  const { error } = await supabase.from("trips").update({ status }).eq("id", tripId);
  if (error) throw new Error(error.message);
}

export async function sendTripMessage(
  tripId: string,
  input: {
    senderName: string;
    senderType: "user" | "ai";
    content: string;
    expenseId?: string | null;
    metadata?: TripMessage["metadata"];
  }
): Promise<TripMessage> {
  const supabase = createClient();

  if (isDemoTripId(tripId) || !supabase) {
    const bundle = loadDemoBundle();
    const msg: TripMessage = {
      id: `msg-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      trip_id: tripId,
      sender_name: input.senderName,
      sender_type: input.senderType,
      content: input.content,
      expense_id: input.expenseId ?? null,
      metadata: input.metadata ?? null,
      created_at: new Date().toISOString(),
    };
    bundle.messages = [...(bundle.messages ?? []), msg];
    saveDemoBundle(bundle);
    return msg;
  }

  const { data, error } = await supabase
    .from("trip_messages")
    .insert({
      trip_id: tripId,
      sender_name: input.senderName,
      sender_type: input.senderType,
      content: input.content,
      expense_id: input.expenseId ?? null,
      metadata: input.metadata ?? null,
    })
    .select("*")
    .single();
  if (error || !data) throw new Error(error?.message ?? "Failed to send message");
  return data as TripMessage;
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ""));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
