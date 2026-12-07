"use client";

import { lazy, Suspense, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Map as MapIcon,
  Receipt,
  Scale,
  Plus,
  Copy,
  Users,
  UserPlus,
  UserMinus,
  RotateCcw,
  Trash2,
  Pencil,
  Eye,
  ChevronDown,
  ChevronUp,
  Image as ImageIcon,
  X,
  Search,
  ArrowRight,
  ArrowLeft,
  MessageSquareText,
  Shield,
  KeyRound,
  Lock,
} from "lucide-react";
import {
  fetchTripBundle,
  addTripMember,
  removeTripMember,
  setMemberLeftStatus,
  setMemberRole,
  addOrInsertStop,
  updateStop,
  deleteStop,
  reorderStop,
  createExpense,
  updateExpense,
  deleteExpense,
  updateTripStatus,
  resetDemoBundle,
  isDemoTripId,
} from "@/lib/trip-service";
import { computeNetBalances, minimizeTransactions } from "@/lib/settlement";
import { formatMoney } from "@/lib/currency";
import {
  EXPENSE_CATEGORIES,
  TRAVEL_MODES,
  formatShortDate,
  getInitials,
  getMemberColor,
  dismissMobileKeyboard,
  generateRandomAlphaCode,
} from "@/lib/utils";
import { useCountUp } from "@/hooks/useCountUp";
import { useOffline } from "@/hooks/useOffline";
import { usePresence } from "@/hooks/usePresence";
import { useActivityFeed } from "@/hooks/useActivityFeed";
import { useTripRealtime } from "@/hooks/useTripRealtime";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";
import { Card, Input, Skeleton } from "@/components/ui/primitives";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useAuth, useToast } from "@/components/providers";
import { OfflineBanner } from "@/components/shared/OfflineBanner";
import { ShareButton } from "@/components/shared/ShareButton";
import { ActivityFeed } from "@/components/shared/ActivityFeed";
import { MemberAvatarStack } from "./MemberAvatarStack";
import { RouteTimeline } from "./RouteTimeline";
import { BalanceCard } from "@/components/expense/BalanceCard";
import { CategoryBadge } from "@/components/expense/CategoryBadge";
import { ExpenseSheet } from "@/components/expense/ExpenseSheet";
import { SettlementView } from "@/components/settle/SettlementView";
import { TripChatPanel } from "@/components/chat/TripChatPanel";
import type { Expense, ExpenseCategory, Stop, TravelMode } from "@/types";

const LeafletMap = lazy(() => import("./LeafletMap"));

type TabKey = "overview" | "route" | "expenses" | "chat" | "settle";

export function TripWorkspace({
  tripId,
  readOnly = false,
  inviteToken,
}: {
  tripId: string;
  readOnly?: boolean;
  inviteToken?: string;
}) {
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const { user } = useAuth();
  const supabase = createClient();

  const [activeTab, setActiveTab] = useState<TabKey>("overview");
  const [expenseSheetOpen, setExpenseSheetOpen] = useState(false);
  const [inviteSheetOpen, setInviteSheetOpen] = useState(false);
  const [encryptedToken, setEncryptedToken] = useState("");
  const [issuingInvite, setIssuingInvite] = useState(false);
  const [inviteError, setInviteError] = useState<string | null>(null);
  const [newPasscode, setNewPasscode] = useState("");
  const [savedAlphaCode, setSavedAlphaCode] = useState<string>(() => {
    if (typeof window === "undefined") return "";
    if (isDemoTripId(tripId)) return "RAJGO";
    try {
      return localStorage.getItem(`tripsplit_trip_code_${tripId}`) || "";
    } catch {
      return "";
    }
  });
  const [savingPasscode, setSavingPasscode] = useState(false);
  const [editingExpense, setEditingExpense] = useState<Expense | null>(null);
  const [expandedExpenseId, setExpandedExpenseId] = useState<string | null>(null);
  const [receiptModalUrl, setReceiptModalUrl] = useState<string | null>(null);
  const [expenseQuery, setExpenseQuery] = useState("");
  const [expenseCategoryFilter, setExpenseCategoryFilter] = useState<
    ExpenseCategory | "all"
  >("all");
  const [newMemberName, setNewMemberName] = useState("");
  const [newMemberJoinDate, setNewMemberJoinDate] = useState(
    new Date().toISOString().slice(0, 10)
  );
  const [addingMember, setAddingMember] = useState(false);

  const currentUser = useMemo(() => {
    if (!user) return null;
    const name =
      (user.user_metadata?.display_name as string | undefined) ||
      user.email?.split("@")[0] ||
      "Traveler";
    return { id: user.id, name };
  }, [user]);

  // Keep active tab purely in React state so nothing leaks into the browser URL bar
  function switchTab(tab: TabKey) {
    dismissMobileKeyboard();
    setActiveTab(tab);
  }

  const { data: aiSettings } = useQuery({
    queryKey: ["public-ai-settings"],
    queryFn: async () => {
      try {
        const localOverride = localStorage.getItem("tripsplit_ai_enabled");
        const res = await fetch("/api/ghostop-auth", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ action: "public-settings" }),
        });
        if (!res.ok) {
          return { aiChatEnabled: localOverride !== "false" };
        }
        const data = (await res.json()) as { aiChatEnabled: boolean };
        return {
          aiChatEnabled:
            localOverride !== null
              ? localOverride !== "false" && data.aiChatEnabled
              : data.aiChatEnabled,
        };
      } catch {
        return { aiChatEnabled: true };
      }
    },
    staleTime: 5_000,
  });

  const aiEnabled = aiSettings?.aiChatEnabled ?? true;

  useEffect(() => {
    if (!aiEnabled && activeTab === "chat") {
      setActiveTab("overview");
    }
  }, [aiEnabled, activeTab]);

  const { data: bundle, isLoading, error } = useQuery({
    queryKey: ["trip", tripId, inviteToken ?? "auth"],
    queryFn: () => fetchTripBundle(tripId, inviteToken),
  });

  useTripRealtime(tripId);
  const onlineUsers = usePresence(tripId, currentUser);
  const { events, setEvents, broadcastEvent } = useActivityFeed(
    tripId,
    bundle?.activity ?? []
  );

  const invalidate = () =>
    queryClient.invalidateQueries({ queryKey: ["trip", tripId] });

  const { isOffline, queuedCount, syncing, flushQueue } = useOffline(
    tripId,
    () => {
      toast("Offline expenses synced!", "success");
      invalidate();
    }
  );

  const actorName = currentUser?.name || bundle?.members[0]?.display_name || "Traveler";

  const netBalances = useMemo(() => {
    if (!bundle) return {};
    return computeNetBalances(bundle.expenses, bundle.splits);
  }, [bundle]);

  const liveTransactions = useMemo(() => {
    if (!bundle) return [];
    return minimizeTransactions(netBalances, bundle.members);
  }, [bundle, netBalances]);

  const totalSpend = useMemo(() => {
    if (!bundle) return 0;
    return bundle.expenses.reduce((s, e) => s + Number(e.amount_in_base), 0);
  }, [bundle]);
  const animatedTotalSpend = useCountUp(totalSpend, 480);

  const filteredExpenses = useMemo(() => {
    if (!bundle) return [];
    const q = expenseQuery.trim().toLowerCase();
    return bundle.expenses.filter((e) => {
      if (expenseCategoryFilter !== "all" && e.category !== expenseCategoryFilter) {
        return false;
      }
      if (q) {
        const hay = `${e.title} ${e.notes ?? ""}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [bundle, expenseQuery, expenseCategoryFilter]);

  const groupedExpenses = useMemo(() => {
    const groups: Record<string, Expense[]> = {};
    for (const e of filteredExpenses) {
      groups[e.expense_date] = groups[e.expense_date] ?? [];
      groups[e.expense_date].push(e);
    }
    return Object.entries(groups).sort(([a], [b]) => b.localeCompare(a));
  }, [filteredExpenses]);

  if (isLoading) {
    return (
      <div className="space-y-5">
        <div className="h-28 animate-pulse rounded-2xl bg-gray-200" />
        <div className="grid gap-4 sm:grid-cols-3">
          <div className="h-28 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-28 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-28 animate-pulse rounded-xl bg-gray-200" />
        </div>
        <div className="grid gap-3 sm:grid-cols-2">
          <div className="h-24 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-24 animate-pulse rounded-xl bg-gray-200" />
        </div>
        <div className="h-64 animate-pulse rounded-xl bg-gray-200" />
        <div className="space-y-2.5">
          <div className="h-16 animate-pulse rounded-xl bg-gray-200" />
          <div className="h-16 animate-pulse rounded-xl bg-gray-200" />
        </div>
      </div>
    );
  }

  if (error || !bundle) {
    return (
      <Card className="text-center">
        <h2 className="text-lg font-bold text-ink">Could not load trip</h2>
        <p className="mt-1 text-sm text-muted">
          {error instanceof Error ? error.message : "Trip not found or access denied."}
        </p>
        <div className="mt-4 flex justify-center gap-2">
          <Link to="/dashboard">
            <Button variant="outline">Back to Dashboard</Button>
          </Link>
          <Link to="/demo">
            <Button>Open Rajasthan Demo</Button>
          </Link>
        </div>
      </Card>
    );
  }

  const { trip, members, stops, expenses, splits, messages = [] } = bundle;
  const effectiveReadOnly = readOnly || trip.status === "closed";
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));
  const adminCreatorName =
    members.find((m) => m.role === "admin")?.display_name ?? actorName;
  const activeInviteValue = encryptedToken || trip.join_code;
  const sharePreviewQs = new URLSearchParams({
    ...(activeInviteValue ? { token: activeInviteValue } : {}),
    t: trip.name,
    a: adminCreatorName,
    o: trip.origin,
    d: trip.destination,
    s: trip.start_date,
    e: trip.end_date,
    ...(savedAlphaCode ? { c: savedAlphaCode } : {}),
  }).toString();
  const joinUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/join?${sharePreviewQs}`
      : `/join?${sharePreviewQs}`;
  const viewUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/trips/${trip.id}/view?${new URLSearchParams({
          t: trip.name,
          a: adminCreatorName,
          o: trip.origin,
          d: trip.destination,
          s: trip.start_date,
          e: trip.end_date,
        }).toString()}`
      : `/trips/${trip.id}/view`;

  function handleRestrictedAction() {
    toast("Read-only mode. Join the trip to make changes.", "info");
  }

  async function openInviteSheet() {
    setInviteSheetOpen(true);
    setInviteError(null);
    setIssuingInvite(true);
    try {
      const res = await fetch("/api/invite-token", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "issue",
          code: trip.join_code,
          expiresInHours: 168,
        }),
      });
      const rawText = await res.text();
      let data: { encryptedToken?: string; error?: string } = {};
      try {
        data = JSON.parse(rawText) as { encryptedToken?: string; error?: string };
      } catch {
        throw new Error(`Invite API returned HTTP ${res.status}`);
      }
      if (!res.ok || !data.encryptedToken) {
        setInviteError(
          data.error || "Using fallback trip invite link."
        );
        setEncryptedToken(trip.join_code);
      } else {
        setEncryptedToken(data.encryptedToken);
      }
    } catch {
      setEncryptedToken(trip.join_code);
    } finally {
      setIssuingInvite(false);
    }
  }

  async function saveNewAlphaCode(rawCode: string) {
    const cleanCode = rawCode.replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 5);
    if (cleanCode.length < 4) {
      toast("Trip code must be 4 or 5 letters (A–Z)", "error");
      return;
    }
    if (!supabase || isDemoTripId(tripId)) {
      setSavedAlphaCode("RAJGO");
      toast("Demo invite code ready: RAJGO", "info");
      return;
    }
    setSavingPasscode(true);
    try {
      const { error } = await supabase.rpc("set_trip_invite_secret", {
        p_trip_id: tripId,
        p_secret: cleanCode,
      });
      if (error) throw new Error(error.message);
      setSavedAlphaCode(cleanCode);
      try {
        localStorage.setItem(`tripsplit_trip_code_${tripId}`, cleanCode);
      } catch {
        // ignore storage quota
      }
      setNewPasscode("");
      toast(`New trip code saved: ${cleanCode}`, "success");
    } catch (err) {
      toast(
        err instanceof Error ? err.message : "Could not update trip code",
        "error"
      );
    } finally {
      setSavingPasscode(false);
    }
  }

  async function handleRotatePasscode(e: React.FormEvent) {
    e.preventDefault();
    await saveNewAlphaCode(newPasscode);
  }

  async function handleAddMember(e: React.FormEvent) {
    e.preventDefault();
    if (!newMemberName.trim()) return;
    setAddingMember(true);
    try {
      const m = await addTripMember(tripId, {
        displayName: newMemberName,
        joinedAt: new Date(`${newMemberJoinDate}T10:00:00Z`).toISOString(),
      });
      await broadcastEvent(m.display_name, "member_joined", {
        note: `Joined ${formatShortDate(newMemberJoinDate)}`,
      });
      setNewMemberName("");
      toast(`${m.display_name} added to trip`, "success");
      invalidate();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not add member", "error");
    } finally {
      setAddingMember(false);
    }
  }

  async function handleToggleLeft(memberId: string, currentlyLeft: boolean, name: string) {
    await setMemberLeftStatus(tripId, memberId, !currentlyLeft);
    await broadcastEvent(actorName, "member_left", { name });
    toast(
      !currentlyLeft ? `${name} marked as left` : `${name} reactivated`,
      "info"
    );
    invalidate();
  }

  async function handleAddOrInsertStop(
    data: {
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
  ) {
    try {
      await addOrInsertStop(tripId, data, insertAfterPosition);
      await broadcastEvent(actorName, "stop_added", { name: data.name });
      toast(`Added stop ${data.name}`, "success");
      invalidate();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not add stop";
      toast(msg, "error");
      throw err;
    }
  }

  async function handleRestoreDefaultRoute() {
    if (!bundle) return;
    const { trip: t } = bundle;
    if (!t.origin?.trim() && !t.destination?.trim()) return;
    try {
      if (t.origin?.trim()) {
        await addOrInsertStop(tripId, {
          name: t.origin.trim(),
          lat: null,
          lng: null,
          arrival_at: null,
          departure_at: null,
          duration_hours: null,
          notes: "Origin",
          travel_mode_from_prev: null,
        });
      }
      if (t.destination?.trim()) {
        await addOrInsertStop(tripId, {
          name: t.destination.trim(),
          lat: null,
          lng: null,
          arrival_at: null,
          departure_at: null,
          duration_hours: null,
          notes: "Destination",
          travel_mode_from_prev: "car",
        });
      }
      await broadcastEvent(actorName, "stop_added", {
        name: `${t.origin} → ${t.destination}`,
      });
      toast("Loaded origin & destination stops!", "success");
      invalidate();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not load route stops", "error");
    }
  }

  async function handleUpdateStop(stopId: string, patch: Partial<Stop>) {
    try {
      await updateStop(tripId, stopId, patch);
      await broadcastEvent(actorName, "stop_updated", { name: patch.name ?? "route leg" });
      invalidate();
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update stop";
      toast(msg, "error");
      throw err;
    }
  }

  async function handleDeleteStop(stopId: string) {
    try {
      await deleteStop(tripId, stopId);
      toast("Stop removed & route re-indexed", "info");
      invalidate();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not remove stop", "error");
    }
  }

  async function handleReorderStop(stopId: string, direction: "up" | "down") {
    try {
      await reorderStop(tripId, stopId, direction);
      invalidate();
    } catch (err) {
      toast(err instanceof Error ? err.message : "Could not reorder stop", "error");
    }
  }

  async function handleCloseTrip() {
    await updateTripStatus(tripId, "closed");
    await broadcastEvent(actorName, "trip_closed", {});
    if (typeof navigator !== "undefined" && navigator.vibrate) {
      navigator.vibrate([15, 40, 20]);
    }
    toast("Trip closed! Settlement plan generated.", "success");
    switchTab("settle");
    invalidate();
  }

  async function handleReopenTrip() {
    await updateTripStatus(tripId, "active");
    toast("Trip reopened", "info");
    invalidate();
  }

  const tabs: {
    key: TabKey;
    label: string;
    mobileLabel?: string;
    icon: typeof LayoutDashboard;
    badge?: number;
  }[] = [
    { key: "overview", label: "Overview", icon: LayoutDashboard },
    { key: "route", label: "Route", icon: MapIcon, badge: stops.length },
    { key: "expenses", label: "Expenses", icon: Receipt, badge: expenses.length },
    ...(aiEnabled
      ? [
          {
            key: "chat" as const,
            label: "AI Chat",
            mobileLabel: "Chat",
            icon: MessageSquareText,
            badge: messages.length,
          },
        ]
      : []),
    { key: "settle", label: "Settle", icon: Scale },
  ];

  return (
    <div className="min-w-0 space-y-5 overflow-x-clip">
      <OfflineBanner
        isOffline={isOffline}
        queuedCount={queuedCount}
        syncing={syncing}
        onSync={flushQueue}
      />

      {isDemoTripId(tripId) && !readOnly && (
        <div className="no-print flex flex-wrap items-center justify-between gap-3 rounded-xl border border-orange-200 bg-orange-50 px-4 py-2.5 text-xs text-orange-950">
          <span>
            <strong>Interactive Demo Mode:</strong> Explore Aman, Riya, Karan (Day 1)
            & Neha (joined Day 4). Changes save locally in your browser.
          </span>
          <button
            type="button"
            onClick={() => {
              const fresh = resetDemoBundle();
              setEvents(fresh.activity);
              switchTab("overview");
              invalidate();
              toast("Demo trip reset to initial state", "info");
            }}
            className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 font-semibold text-accent shadow-sm hover:bg-orange-100"
          >
            <RotateCcw className="h-3 w-3" />
            Reset Demo
          </button>
        </div>
      )}

      {/* Top Trip Header */}
      <div className="overflow-hidden rounded-2xl border border-border bg-white shadow-sm">
        <div className="h-1.5 w-full bg-gradient-to-r from-brand via-sky-400 to-accent" />
        <div className="p-5">
        {!isDemoTripId(tripId) && !readOnly && (
          <div className="no-print mb-2">
            <Link
              to="/dashboard"
              className="inline-flex items-center gap-1 text-xs font-semibold text-muted hover:text-brand"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to My Trips
            </Link>
          </div>
        )}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-black tracking-tight text-ink">
                {trip.name}
              </h1>
              <span
                className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                  trip.status === "closed"
                    ? "bg-slate-100 text-slate-600"
                    : "bg-green-100 text-green-700"
                }`}
              >
                {trip.status === "closed" ? "Closed" : "Active"}
              </span>
              {readOnly && (
                <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                  <Eye className="h-3 w-3" />
                  Read-Only View
                </span>
              )}
            </div>
            <p className="mt-1 text-xs font-medium text-muted">
              {trip.origin} → {trip.destination} ·{" "}
              {formatShortDate(trip.start_date)} – {formatShortDate(trip.end_date)} ·{" "}
              Base: <span className="font-bold text-ink">{trip.currency}</span>
            </p>
          </div>

          <div className="no-print flex flex-wrap items-center gap-2.5">
            <MemberAvatarStack members={members} onlineUsers={onlineUsers} />
            {!readOnly && (
              <>
                <Button variant="outline" size="sm" onClick={openInviteSheet}>
                  <UserPlus className="h-3.5 w-3.5 text-brand" />
                  Invite Crew
                </Button>
                <Link to={`/trips/${trip.id}/view`}>
                  <Button variant="ghost" size="sm" title={viewUrl}>
                    <Eye className="h-3.5 w-3.5" />
                    Public View
                  </Button>
                </Link>
              </>
            )}
          </div>
        </div>

        {/* Desktop Tab Bar */}
        <div className="no-print mt-4 hidden gap-2 border-t border-border pt-3 md:flex">
          {tabs.map((t) => {
            const Icon = t.icon;
            const active = activeTab === t.key;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => switchTab(t.key)}
                className={`inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs font-bold transition ${
                  active
                    ? "bg-brand text-white shadow-sm"
                    : "text-muted hover:bg-slate-100 hover:text-ink"
                }`}
              >
                <Icon className="h-4 w-4" />
                <span>{t.label}</span>
                {t.badge !== undefined && (
                  <span
                    className={`rounded-full px-1.5 py-0.5 text-xs font-bold ${
                      active
                        ? "bg-white/20 text-white"
                        : "bg-slate-100 text-muted"
                    }`}
                  >
                    {t.badge}
                  </span>
                )}
              </button>
            );
          })}
        </div>
        </div>
      </div>

      {/* TAB 1: OVERVIEW */}
      {activeTab === "overview" && (
        <div className="space-y-5">
          {/* Swagbucks Hero Stats */}
          <div className="grid gap-4 sm:grid-cols-3">
            <Card className="border-sky-200 bg-gradient-to-br from-white to-sky-50">
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                Total Trip Spend
              </p>
              <p className="mt-1 text-4xl font-black tabular-nums text-brand">
                {formatMoney(animatedTotalSpend, trip.currency)}
              </p>
              {trip.budget && Number(trip.budget) > 0 ? (
                <div className="mt-2 space-y-1">
                  <div className="flex items-center justify-between text-xs font-medium text-muted">
                    <span>Budget {formatMoney(Number(trip.budget), trip.currency)}</span>
                    <span>{Math.round((totalSpend / Number(trip.budget)) * 100)}%</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-sky-100">
                    <div
                      className={`h-full rounded-full ${
                        totalSpend / Number(trip.budget) < 0.8
                          ? "bg-positive"
                          : totalSpend <= Number(trip.budget)
                            ? "bg-amber-500"
                            : "bg-negative"
                      }`}
                      style={{
                        width: `${Math.min(100, Math.round((totalSpend / Number(trip.budget)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-xs text-muted">
                  {expenses.length} expense(s) logged
                </p>
              )}
            </Card>
            <Card>
              <div className="flex items-center justify-between">
                <p className="text-xs font-bold uppercase tracking-wider text-muted">
                  Planned Stops
                </p>
                <button
                  type="button"
                  onClick={() => switchTab("route")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline"
                >
                  Open Map
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
              <p className="mt-1 text-3xl font-black tabular-nums text-ink">
                {stops.length}
              </p>
              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-muted">
                {[...stops]
                  .sort((a, b) => a.position - b.position)
                  .map((s, i) => (
                    <span key={s.id} className="inline-flex items-center gap-1">
                      {i > 0 && (
                        <span>
                          {TRAVEL_MODES[s.travel_mode_from_prev ?? "car"]?.emoji ?? "→"}
                        </span>
                      )}
                      <span className="font-medium text-ink">{s.name}</span>
                    </span>
                  ))}
              </div>
            </Card>
            <Card>
              <p className="text-xs font-bold uppercase tracking-wider text-muted">
                Crew Status
              </p>
              <p className="mt-1 text-3xl font-black tabular-nums text-accent">
                {members.filter((m) => !m.left_at).length} active
              </p>
              <p className="mt-1 text-xs text-muted">
                {members.length} total traveler(s)
              </p>
            </Card>
          </div>

          {/* Live Balances (Ghost-blurred in Read-Only preview) */}
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-ink">Live Balances</h2>
                <p className="text-xs text-muted">
                  Green = gets money back · Red = needs to pay
                </p>
              </div>
              {!readOnly && trip.status === "active" && (
                <Button variant="accent" size="sm" onClick={handleCloseTrip}>
                  Close Trip &amp; Settle
                </Button>
              )}
            </div>

            <div className="relative">
              <div
                className={`space-y-3 ${
                  readOnly ? "pointer-events-none select-none blur-sm opacity-60" : ""
                }`}
              >
                <div className="grid gap-3 sm:grid-cols-2">
                  {members.map((m) => (
                    <BalanceCard
                      key={m.id}
                      member={m}
                      netBalance={netBalances[m.id] ?? 0}
                      currency={trip.currency}
                      transactions={liveTransactions}
                    />
                  ))}
                </div>

                {liveTransactions.length > 0 && (
                  <div className="rounded-xl border border-border bg-white p-4">
                    <p className="mb-2.5 text-xs font-bold uppercase tracking-wider text-muted">
                      Who Owes Whom Right Now ({liveTransactions.length} transfer
                      {liveTransactions.length > 1 ? "s" : ""})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {liveTransactions.map((t, idx) => (
                        <div
                          key={`${t.fromId}-${t.toId}-${idx}`}
                          className="inline-flex items-center gap-2 rounded-lg border border-border bg-surface px-3 py-1.5 text-xs font-semibold text-ink"
                        >
                          <span className="text-negative">{t.fromName}</span>
                          <ArrowRight className="h-3.5 w-3.5 text-muted" />
                          <span className="text-positive">{t.toName}</span>
                          <span className="font-mono font-black tabular-nums text-ink">
                            {formatMoney(t.amount, trip.currency)}
                          </span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {readOnly && (
                <div className="absolute inset-0 flex items-center justify-center p-4">
                  <div className="max-w-sm rounded-2xl border border-border bg-white/90 p-5 text-center shadow-xl backdrop-blur-md">
                    <Lock className="mx-auto h-6 w-6 text-brand" />
                    <p className="mt-2 text-sm font-bold text-ink">
                      Want to see who owes what? Join the trip to unlock the settlement.
                    </p>
                    <Link
                      to={`/join?${new URLSearchParams({
                        ...(inviteToken ? { token: inviteToken } : {}),
                        t: trip.name,
                        a: adminCreatorName,
                        o: trip.origin,
                        d: trip.destination,
                        s: trip.start_date,
                        e: trip.end_date,
                      }).toString()}`}
                      className="mt-4 inline-block"
                    >
                      <Button size="sm">Join Trip</Button>
                    </Link>
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Activity Feed + Member Management */}
          <div className="grid min-w-0 gap-5 lg:grid-cols-2">
            <ActivityFeed events={events} />

            <Card className="min-w-0">
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
                  <Users className="h-3.5 w-3.5 text-brand" />
                  Members, Active Status &amp; Settings Access
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-green-50 px-2.5 py-0.5 text-xs font-semibold text-green-700">
                  <span className="h-2 w-2 rounded-full bg-positive" />
                  {onlineUsers.length > 0
                    ? `${onlineUsers.length} active online`
                    : `${members.filter((m) => !m.left_at).length} active in trip`}
                </span>
              </div>

              <div className="space-y-2">
                {members.map((m, idx) => {
                  const isCreator = trip.created_by
                    ? m.user_id === trip.created_by
                    : idx === 0;
                  const canModifySettings = m.role === "admin";
                  const joinedDay = new Date(m.joined_at).toISOString().slice(0, 10);
                  const isLateJoiner = joinedDay > trip.start_date;
                  const isOnlineNow = onlineUsers.some(
                    (u) => u.user_id === m.user_id || u.name === m.display_name
                  );

                  return (
                    <div
                      key={m.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-surface px-3 py-2 text-xs"
                    >
                      <div>
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className={`h-2 w-2 rounded-full ${
                              m.left_at
                                ? "bg-slate-300"
                                : isOnlineNow
                                  ? "bg-positive"
                                  : "bg-sky-400"
                            }`}
                            title={
                              m.left_at
                                ? "Left trip"
                                : isOnlineNow
                                  ? "Online right now"
                                  : "Active trip member"
                            }
                          />
                          <span className="font-bold text-ink">{m.display_name}</span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                              isLateJoiner
                                ? "bg-sky-50 text-sky-700"
                                : "bg-white text-muted"
                            }`}
                            title={
                              isLateJoiner
                                ? `Mid-trip joiner (${formatShortDate(m.joined_at)}). Excluded from earlier expenses unless overridden.`
                                : `Member since ${formatShortDate(m.joined_at)}`
                            }
                          >
                            Joined {formatShortDate(m.joined_at)}
                          </span>
                          {isCreator ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-xs font-bold text-sky-700">
                              <Shield className="h-3 w-3" />
                              Creator · Can Modify Settings
                            </span>
                          ) : canModifySettings ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                              <Shield className="h-3 w-3" />
                              Co-Admin · Can Modify Settings
                            </span>
                          ) : (
                            <span className="rounded-full bg-white px-2 py-0.5 text-xs font-semibold text-muted">
                              Member
                            </span>
                          )}
                          {isOnlineNow && (
                            <span className="text-xs font-semibold text-positive">
                              · Online now
                            </span>
                          )}
                        </div>
                        <p className="mt-0.5 text-xs text-muted">
                          {m.left_at
                            ? `Left ${formatShortDate(m.left_at)} · Excluded from newer expenses`
                            : isLateJoiner
                              ? "Active · Expenses before join date auto-exclude unless overridden"
                              : "Active since trip start"}
                        </p>
                      </div>

                      {!readOnly && !isCreator && (
                        <div className="flex flex-wrap items-center gap-1.5">
                          {!m.left_at && (
                            <button
                              type="button"
                              onClick={async () => {
                                const nextRole =
                                  m.role === "admin" ? "member" : "admin";
                                await setMemberRole(tripId, m.id, nextRole);
                                await broadcastEvent(actorName, "member_joined", {
                                  note:
                                    nextRole === "admin"
                                      ? `granted settings access to ${m.display_name}`
                                      : `removed settings access from ${m.display_name}`,
                                });
                                toast(
                                  nextRole === "admin"
                                    ? `${m.display_name} can now modify trip settings`
                                    : `Revoked settings access for ${m.display_name}`,
                                  "info"
                                );
                                invalidate();
                              }}
                              className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs font-semibold ${
                                m.role === "admin"
                                  ? "border-amber-300 bg-amber-50 text-amber-800 hover:bg-amber-100"
                                  : "border-border bg-white text-ink hover:bg-slate-50"
                              }`}
                            >
                              <Shield className="h-3 w-3" />
                              {m.role === "admin" ? "Revoke Settings" : "Allow Settings"}
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              handleToggleLeft(m.id, Boolean(m.left_at), m.display_name)
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-border bg-white px-2 py-1 text-xs font-semibold text-ink hover:bg-slate-50"
                          >
                            <UserMinus className="h-3 w-3" />
                            {m.left_at ? "Rejoin" : "Mark Left"}
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              try {
                                await removeTripMember(tripId, m.id);
                                await broadcastEvent(actorName, "member_left", {
                                  name: m.display_name,
                                });
                                toast(`Removed ${m.display_name}`, "info");
                                invalidate();
                              } catch (err) {
                                toast(
                                  err instanceof Error ? err.message : "Could not remove member",
                                  "error"
                                );
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-xs font-semibold text-negative hover:bg-rose-50"
                            title="Remove member"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              {!readOnly && (
                <form
                  onSubmit={handleAddMember}
                  className="mt-4 grid grid-cols-1 gap-2 border-t border-border pt-3 sm:grid-cols-12"
                >
                  <Input
                    value={newMemberName}
                    onChange={(e) => setNewMemberName(e.target.value)}
                    placeholder="Add traveler name..."
                    className="h-9 text-xs sm:col-span-5"
                  />
                  <Input
                    type="date"
                    value={newMemberJoinDate}
                    onChange={(e) => setNewMemberJoinDate(e.target.value)}
                    title="Join date for temporal expense eligibility"
                    className="h-9 text-xs sm:col-span-4"
                  />
                  <Button
                    type="submit"
                    size="sm"
                    disabled={addingMember}
                    className="h-9 sm:col-span-3"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Add
                  </Button>
                </form>
              )}
            </Card>
          </div>
        </div>
      )}

      {/* TAB 2: ROUTE */}
      {activeTab === "route" && (
        <div className="space-y-5">
          <Suspense
            fallback={
              <div className="relative h-80 w-full overflow-hidden rounded-xl border border-border bg-white p-4">
                <div className="h-full w-full animate-pulse rounded-lg bg-gray-200" />
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center gap-2">
                  <MapIcon className="h-6 w-6 text-brand" />
                  <span className="rounded-lg bg-white/90 px-3 py-1 text-xs font-semibold text-ink shadow-sm">
                    Loading route map...
                  </span>
                </div>
              </div>
            }
          >
            <LeafletMap stops={stops} />
          </Suspense>
          <RouteTimeline
            stops={stops}
            tripOrigin={trip.origin}
            tripDestination={trip.destination}
            readOnly={effectiveReadOnly}
            onRestrictedAction={readOnly ? handleRestrictedAction : undefined}
            onAddOrInsert={handleAddOrInsertStop}
            onUpdateStop={handleUpdateStop}
            onDeleteStop={handleDeleteStop}
            onReorderStop={handleReorderStop}
            onRestoreDefaultRoute={handleRestoreDefaultRoute}
          />
        </div>
      )}

      {/* TAB 3: EXPENSES */}
      {activeTab === "expenses" && (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-lg font-bold text-ink">
                Expenses ({filteredExpenses.length}
                {filteredExpenses.length !== expenses.length
                  ? ` of ${expenses.length}`
                  : ""}
                )
              </h2>
              <p className="text-xs text-muted">
                Tap an expense to inspect per-member splits &amp; join-date eligibility
              </p>
            </div>
            {!effectiveReadOnly ? (
              <Button
                onClick={() => {
                  setEditingExpense(null);
                  setExpenseSheetOpen(true);
                }}
              >
                <Plus className="h-4 w-4" />
                Add Expense
              </Button>
            ) : (
              readOnly && (
                <Button
                  variant="outline"
                  onClick={handleRestrictedAction}
                  className="opacity-75"
                >
                  <Plus className="h-4 w-4" />
                  Add Expense
                </Button>
              )
            )}
          </div>

          {expenses.length > 0 && (
            <div className="space-y-2.5 rounded-xl border border-border bg-white p-3.5">
              <div className="relative">
                <Search className="absolute left-3 top-3 h-4 w-4 text-muted" />
                <Input
                  value={expenseQuery}
                  onChange={(e) => setExpenseQuery(e.target.value)}
                  placeholder="Search expenses by title or notes..."
                  className="pl-9"
                />
              </div>
              <div className="flex gap-2 overflow-x-auto pb-0.5">
                <button
                  type="button"
                  onClick={() => setExpenseCategoryFilter("all")}
                  className={`shrink-0 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                    expenseCategoryFilter === "all"
                      ? "border-brand bg-brand text-white"
                      : "border-border bg-surface text-ink hover:bg-slate-100"
                  }`}
                >
                  All
                </button>
                {Object.entries(EXPENSE_CATEGORIES).map(([key, info]) => (
                  <button
                    type="button"
                    key={key}
                    onClick={() => setExpenseCategoryFilter(key as ExpenseCategory)}
                    className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1 text-xs font-semibold transition ${
                      expenseCategoryFilter === key
                        ? "border-brand bg-sky-50 text-brand"
                        : "border-border bg-surface text-ink hover:bg-slate-100"
                    }`}
                  >
                    <span>{info.emoji}</span>
                    <span>{info.label}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {groupedExpenses.length === 0 ? (
            <Card className="border-dashed text-center">
              <Receipt className="mx-auto h-8 w-8 text-brand" />
              <p className="mt-2 text-sm font-bold text-ink">
                No expenses logged yet
              </p>
              <p className="mt-1 text-xs text-muted">
                Add hotel stays, meals, or transport to track live group balances.
              </p>
              {!effectiveReadOnly && (
                <Button
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setEditingExpense(null);
                    setExpenseSheetOpen(true);
                  }}
                >
                  <Plus className="h-4 w-4" />
                  Add First Expense
                </Button>
              )}
            </Card>
          ) : (
            <div className="space-y-5">
              {groupedExpenses.map(([dateKey, items]) => (
                <div key={dateKey} className="space-y-2.5">
                  <p className="text-xs font-bold uppercase tracking-wider text-muted">
                    {formatShortDate(dateKey)} ({dateKey})
                  </p>
                  {items.map((exp) => {
                    const cat =
                      EXPENSE_CATEGORIES[exp.category] ?? EXPENSE_CATEGORIES.other;
                    const payer = memberById[exp.paid_by]?.display_name ?? "Unknown";
                    const expSplits = splits.filter((s) => s.expense_id === exp.id);
                    const expanded = expandedExpenseId === exp.id;

                    return (
                      <div
                        key={exp.id}
                        className="relative overflow-hidden rounded-xl border border-border bg-white shadow-sm transition hover:shadow-md"
                      >
                        <div
                          className={`absolute bottom-0 left-0 top-0 w-1 ${cat.barClass}`}
                        />
                        <div className="p-4 pl-5">
                          <div className="flex items-start justify-between gap-3">
                            <button
                              type="button"
                              onClick={() =>
                                setExpandedExpenseId(expanded ? null : exp.id)
                              }
                              className="flex-1 text-left"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-bold text-ink">
                                  {exp.title}
                                </span>
                                <CategoryBadge category={exp.category} />
                                {exp.is_fixed_cost && (
                                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold text-slate-700">
                                    Fixed Cost
                                  </span>
                                )}
                              </div>
                              <p className="mt-1 text-xs text-muted">
                                Paid by{" "}
                                <span className="font-semibold text-ink">
                                  {payer}
                                </span>{" "}
                                · {exp.split_type === "exact" ? "Exact" : "Equal"} split
                                among {expSplits.length}
                              </p>
                              {/* Split participant avatars + greyed-out late joiner indicators */}
                              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                                {expSplits.map((s) => {
                                  const m = memberById[s.member_id];
                                  if (!m) return null;
                                  return (
                                    <span
                                      key={s.id}
                                      style={{ backgroundColor: getMemberColor(m.id) }}
                                      title={`${m.display_name}: ${formatMoney(s.amount, trip.currency)}${s.override_eligible ? " (Admin override)" : ""}`}
                                      className="inline-flex h-6 w-6 items-center justify-center rounded-full text-xs font-bold text-white shadow-sm"
                                    >
                                      {getInitials(m.display_name).slice(0, 1)}
                                    </span>
                                  );
                                })}
                                {members
                                  .filter(
                                    (m) =>
                                      !expSplits.some((s) => s.member_id === m.id) &&
                                      new Date(m.joined_at).toISOString().slice(0, 10) >
                                        exp.expense_date
                                  )
                                  .map((lateM) => (
                                    <span
                                      key={`excl-${lateM.id}`}
                                      title={`Excluded: Joined after this expense (${formatShortDate(lateM.joined_at)})`}
                                      className="inline-flex h-6 items-center gap-1 rounded-full border border-dashed border-slate-300 bg-slate-100 px-2 text-xs font-medium text-slate-500 opacity-60 grayscale"
                                    >
                                      <span>{getInitials(lateM.display_name).slice(0, 1)}</span>
                                      <span className="hidden sm:inline">
                                        Excluded ({lateM.display_name})
                                      </span>
                                    </span>
                                  ))}
                              </div>
                            </button>

                            <div className="flex items-center gap-2">
                              <div className="text-right">
                                <p className="text-base font-black tabular-nums text-ink">
                                  {formatMoney(exp.amount_in_base, trip.currency)}
                                </p>
                                {exp.currency !== trip.currency && (
                                  <p className="text-xs text-muted">
                                    Orig: {formatMoney(exp.amount, exp.currency)}
                                  </p>
                                )}
                              </div>
                              {exp.receipt_url && (
                                <button
                                  type="button"
                                  onClick={() => setReceiptModalUrl(exp.receipt_url)}
                                  className="rounded-lg border border-border p-1.5 text-brand hover:bg-sky-50"
                                  title="View receipt"
                                >
                                  <ImageIcon className="h-3.5 w-3.5" />
                                </button>
                              )}
                              {!effectiveReadOnly && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingExpense(exp);
                                      setExpenseSheetOpen(true);
                                    }}
                                    className="rounded-lg p-1.5 text-muted hover:bg-slate-100 hover:text-ink"
                                    title="Edit expense"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteExpense(tripId, exp.id);
                                      toast("Expense removed", "info");
                                      invalidate();
                                    }}
                                    className="rounded-lg p-1.5 text-muted hover:bg-red-50 hover:text-negative"
                                    title="Delete expense"
                                  >
                                    <Trash2 className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  setExpandedExpenseId(expanded ? null : exp.id)
                                }
                                className="rounded-lg p-1 text-muted hover:bg-slate-100"
                              >
                                {expanded ? (
                                  <ChevronUp className="h-4 w-4" />
                                ) : (
                                  <ChevronDown className="h-4 w-4" />
                                )}
                              </button>
                            </div>
                          </div>

                          {expanded && (
                            <div className="mt-3 border-t border-border pt-3 text-xs">
                              {exp.notes && (
                                <p className="mb-2 text-muted">{exp.notes}</p>
                              )}
                              <div className="grid gap-1.5 sm:grid-cols-2">
                                {expSplits.map((s) => (
                                  <div
                                    key={s.id}
                                    className="flex items-center justify-between rounded-lg bg-surface px-3 py-1.5"
                                  >
                                    <span className="font-medium text-ink">
                                      {memberById[s.member_id]?.display_name ??
                                        "Member"}
                                      {s.override_eligible && (
                                        <span className="ml-1.5 text-xs font-bold text-amber-700">
                                          (Override)
                                        </span>
                                      )}
                                    </span>
                                    <span className="font-mono font-semibold text-ink">
                                      {formatMoney(s.amount, trip.currency)}
                                    </span>
                                  </div>
                                ))}
                                {members
                                  .filter(
                                    (m) =>
                                      !expSplits.some((s) => s.member_id === m.id) &&
                                      new Date(m.joined_at).toISOString().slice(0, 10) >
                                        exp.expense_date
                                  )
                                  .map((lateM) => (
                                    <div
                                      key={`excl-row-${lateM.id}`}
                                      title="Excluded: Joined after this expense."
                                      className="flex items-center justify-between rounded-lg border border-dashed border-slate-200 bg-slate-50 px-3 py-1.5 text-slate-500 opacity-75"
                                    >
                                      <span className="font-medium">
                                        {lateM.display_name}
                                      </span>
                                      <span className="text-xs italic">
                                        Excluded: Joined after this expense
                                      </span>
                                    </div>
                                  ))}
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: AI GROUP CHAT (completely hidden when disabled by admin) */}
      {aiEnabled && activeTab === "chat" && (
        <TripChatPanel
          trip={trip}
          members={members}
          messages={messages}
          defaultSenderName={actorName}
          readOnly={effectiveReadOnly}
          expenses={expenses}
          stops={stops}
          netBalances={netBalances}
          transactions={liveTransactions}
          totalSpend={totalSpend}
          onExpenseMutated={async (actor, evType, payload) => {
            await broadcastEvent(actor, evType, payload);
            invalidate();
          }}
        />
      )}

      {/* TAB 5: SETTLE */}
      {activeTab === "settle" && (
        <SettlementView
          trip={trip}
          members={members}
          expenses={expenses}
          splits={splits}
          readOnly={readOnly}
          showAiSummary={aiEnabled}
          onCloseTrip={handleCloseTrip}
          onReopenTrip={handleReopenTrip}
        />
      )}

      {/* Floating Action Button (+) — scoped to the Expenses section */}
      {activeTab === "expenses" &&
        (!effectiveReadOnly ? (
          <button
            type="button"
            onClick={() => {
              setEditingExpense(null);
              setExpenseSheetOpen(true);
            }}
            aria-label="Add expense"
            className="no-print fixed bottom-20 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-accent text-white shadow-xl transition hover:scale-105 hover:bg-orange-600 md:bottom-8 md:right-8"
          >
            <Plus className="h-6 w-6" />
          </button>
        ) : (
          readOnly && (
            <button
              type="button"
              onClick={handleRestrictedAction}
              aria-label="Add expense (read-only)"
              className="no-print fixed bottom-20 right-5 z-40 flex h-14 w-14 items-center justify-center rounded-full bg-slate-300 text-slate-600 shadow-lg md:bottom-8 md:right-8"
              title="Read-only mode"
            >
              <Plus className="h-6 w-6" />
            </button>
          )
        ))}

      {/* Mobile Bottom Nav */}
      <nav
        className={`no-print fixed bottom-0 left-0 right-0 z-30 grid w-full max-w-full overflow-hidden border-t border-border bg-white/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden ${
          aiEnabled ? "grid-cols-5" : "grid-cols-4"
        }`}
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => switchTab(t.key)}
              className={`flex min-w-0 flex-col items-center justify-center gap-0.5 px-1 py-2 text-xs font-semibold leading-tight ${
                active ? "text-brand" : "text-muted"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span className="max-w-full truncate">{t.mobileLabel ?? t.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Expense Entry Sheet */}
      {!effectiveReadOnly && (
        <ExpenseSheet
          open={expenseSheetOpen}
          onOpenChange={(open) => {
            setExpenseSheetOpen(open);
            if (!open) setEditingExpense(null);
          }}
          members={members}
          baseCurrency={trip.currency}
          defaultDate={trip.end_date}
          editingExpense={editingExpense}
          editingSplits={
            editingExpense
              ? splits.filter((s) => s.expense_id === editingExpense.id)
              : []
          }
          onSubmitExpense={async (payload) => {
            if (editingExpense) {
              await updateExpense(tripId, editingExpense.id, payload);
              await broadcastEvent(
                memberById[payload.paid_by]?.display_name ?? actorName,
                "expense_edited",
                { title: payload.title }
              );
              toast("Expense updated & balances recalculated!", "success");
              setEditingExpense(null);
              invalidate();
              return;
            }
            const res = await createExpense(tripId, payload);
            if (res.queuedOffline) {
              toast("Saved offline — will sync automatically when back online", "info");
            } else {
              await broadcastEvent(
                memberById[payload.paid_by]?.display_name ?? actorName,
                "expense_added",
                {
                  title: payload.title,
                  amount: payload.amount,
                  currency: payload.currency,
                }
              );
              toast("Expense saved & balances updated!", "success");
              invalidate();
            }
          }}
        />
      )}

      {/* Invite Friends & 5-Letter Code Sheet */}
      {!readOnly && (
        <Sheet open={inviteSheetOpen} onOpenChange={setInviteSheetOpen}>
          <SheetContent
            title="Invite Friends to This Trip"
            description="Share the trip invite link and the 4–5 letter code so friends can hop right in."
          >
            <div className="space-y-4">
              {inviteError && (
                <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                  {inviteError}
                </div>
              )}

              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Trip Invite Link
                </label>
                <div className="flex gap-2">
                  <Input
                    readOnly
                    value={issuingInvite ? "Preparing invite link..." : joinUrl}
                    className="font-mono text-xs"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    disabled={issuingInvite}
                    onClick={async () => {
                      await navigator.clipboard.writeText(joinUrl);
                      toast("Copied trip invite link!", "success");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </div>

              <div className="rounded-xl border border-sky-200 bg-sky-50/50 p-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="flex items-center gap-1.5 text-xs font-bold text-ink">
                    <KeyRound className="h-3.5 w-3.5 text-brand" />
                    5-Letter Crew Code
                  </span>
                  <button
                    type="button"
                    disabled={savingPasscode}
                    onClick={() => void saveNewAlphaCode(generateRandomAlphaCode(5))}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-brand hover:underline disabled:opacity-50"
                  >
                    <RotateCcw className="h-3 w-3" />
                    {savingPasscode ? "Updating..." : "Generate New Code"}
                  </button>
                </div>

                {savedAlphaCode ? (
                  <div className="mt-3 flex items-center justify-center gap-2">
                    {savedAlphaCode.split("").map((ch, idx) => (
                      <span
                        key={idx}
                        className="flex h-11 w-10 items-center justify-center rounded-xl border-2 border-brand bg-white font-mono text-lg font-black text-ink shadow-sm"
                      >
                        {ch}
                      </span>
                    ))}
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-muted">
                    Tap &ldquo;Generate New Code&rdquo; to display a fresh 5-letter crew code here.
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={issuingInvite}
                    onClick={async () => {
                      const codeText = savedAlphaCode
                        ? `\nTrip Code: ${savedAlphaCode}`
                        : "";
                      await navigator.clipboard.writeText(
                        `Join "${trip.name}" (${trip.origin} → ${trip.destination}) on TripSplit!\n${joinUrl}${codeText}`
                      );
                      toast("Copied invite link & details!", "success");
                    }}
                  >
                    <Copy className="h-3.5 w-3.5" />
                    {savedAlphaCode ? "Copy Link + Code" : "Copy Invite"}
                  </Button>
                  <ShareButton
                    title={`Join ${adminCreatorName}'s trip to ${trip.name}!`}
                    text={`✈️ *${trip.name}* on TripSplit\n📍 ${trip.origin} → ${trip.destination} (${formatShortDate(trip.start_date)} – ${formatShortDate(trip.end_date)})${
                      savedAlphaCode ? `\n🔑 Trip Code: *${savedAlphaCode}*` : ""
                    }\n👇 Preview itinerary & join our crew:`}
                    url={joinUrl}
                    label="Share"
                  />
                </div>
              </div>

              <form
                onSubmit={handleRotatePasscode}
                className="space-y-2 border-t border-border pt-3.5"
              >
                <p className="text-xs font-semibold text-muted">
                  Or set a custom 4–5 letter code:
                </p>
                <div className="flex gap-2">
                  <Input
                    type="text"
                    minLength={4}
                    maxLength={5}
                    required
                    value={newPasscode}
                    onChange={(e) =>
                      setNewPasscode(
                        e.target.value
                          .replace(/[^a-zA-Z]/g, "")
                          .toUpperCase()
                          .slice(0, 5)
                      )
                    }
                    placeholder="e.g. GOAFN"
                    className="font-mono font-bold uppercase tracking-widest"
                  />
                  <Button type="submit" size="sm" disabled={savingPasscode}>
                    {savingPasscode ? "Saving..." : "Set Code"}
                  </Button>
                </div>
              </form>
            </div>
          </SheetContent>
        </Sheet>
      )}

      {/* Receipt Preview Modal */}
      {receiptModalUrl && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4"
          onClick={() => setReceiptModalUrl(null)}
        >
          <div
            className="relative max-h-[85vh] max-w-lg overflow-hidden rounded-2xl bg-white p-3"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setReceiptModalUrl(null)}
              className="absolute right-4 top-4 rounded-full bg-white/90 p-1.5 text-ink shadow"
            >
              <X className="h-4 w-4" />
            </button>
            <img
              src={receiptModalUrl}
              alt="Receipt"
              className="max-h-[75vh] w-full rounded-xl object-contain"
            />
          </div>
        </div>
      )}
    </div>
  );
}
