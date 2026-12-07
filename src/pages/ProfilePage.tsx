import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  UserCircle,
  KeyRound,
  Wallet,
  Compass,
  Users,
  Trash2,
  Repeat,
  Lock,
  ExternalLink,
  ShieldCheck,
  Receipt,
  CheckCircle2,
  AlertCircle,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { useAuth, useToast } from "@/components/providers";
import { formatMoney } from "@/lib/currency";
import { formatShortDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, Input } from "@/components/ui/primitives";
import { CategoryBadge } from "@/components/expense/CategoryBadge";
import type { Expense, ExpenseSplit, Trip, TripMember } from "@/types";

interface ProfileBundleData {
  trips: Trip[];
  memberships: TripMember[];
  expenses: Expense[];
  splits: ExpenseSplit[];
}

export default function ProfilePage() {
  const supabase = createClient();
  const { user, refreshAuth } = useAuth();
  const { toast } = useToast();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const providers = (user?.app_metadata?.providers as string[] | undefined) ?? [];
  const hasEmailProvider =
    providers.includes("email") ||
    Boolean(user?.identities?.some((id) => id.provider === "email"));
  const hasGoogleProvider =
    providers.includes("google") ||
    Boolean(user?.identities?.some((id) => id.provider === "google"));

  // Password form state
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordStatus, setPasswordStatus] = useState<{
    tone: "ok" | "err";
    text: string;
  } | null>(null);
  const [passwordAddedLocally, setPasswordAddedLocally] = useState(false);

  // Creator-verified delete state
  const [deletingTrip, setDeletingTrip] = useState<Trip | null>(null);
  const [deletePassword, setDeletePassword] = useState("");
  const [deletingSubmitting, setDeletingSubmitting] = useState(false);

  const { data, isLoading } = useQuery<ProfileBundleData>({
    queryKey: ["profile-overview", user?.id ?? "none"],
    enabled: Boolean(user && supabase),
    queryFn: async () => {
      if (!supabase || !user) {
        return { trips: [], memberships: [], expenses: [], splits: [] };
      }

      const { data: myMemberRows } = await supabase
        .from("trip_members")
        .select("*")
        .eq("user_id", user.id);

      const memberships = (myMemberRows ?? []) as TripMember[];
      const memberTripIds = memberships.map((m) => m.trip_id);

      const { data: hostedTripsRows } = await supabase
        .from("trips")
        .select("*")
        .eq("created_by", user.id)
        .order("created_at", { ascending: false });

      const allTripIds = Array.from(
        new Set([
          ...memberTripIds,
          ...((hostedTripsRows ?? []) as Trip[]).map((t) => t.id),
        ])
      );

      if (allTripIds.length === 0) {
        return { trips: [], memberships, expenses: [], splits: [] };
      }

      const [tripsRes, expensesRes] = await Promise.all([
        supabase
          .from("trips")
          .select("*")
          .in("id", allTripIds)
          .order("created_at", { ascending: false }),
        supabase
          .from("expenses")
          .select("*")
          .in("trip_id", allTripIds)
          .order("expense_date", { ascending: false }),
      ]);

      const expenses = (expensesRes.data ?? []) as Expense[];
      const expIds = expenses.map((e) => e.id);
      let splits: ExpenseSplit[] = [];
      if (expIds.length > 0) {
        const splitsRes = await supabase
          .from("expense_splits")
          .select("*")
          .in("expense_id", expIds);
        splits = (splitsRes.data ?? []) as ExpenseSplit[];
      }

      return {
        trips: (tripsRes.data ?? []) as Trip[],
        memberships,
        expenses,
        splits,
      };
    },
  });

  const summary = useMemo(() => {
    const trips = data?.trips ?? [];
    const memberships = data?.memberships ?? [];
    const expenses = data?.expenses ?? [];
    const splits = data?.splits ?? [];

    const myMemberIds = new Set(memberships.map((m) => m.id));
    const tripById = Object.fromEntries(trips.map((t) => [t.id, t]));

    const hostedTrips = trips.filter((t) => t.created_by === user?.id);
    const joinedTrips = trips.filter((t) => t.created_by !== user?.id);

    let totalPaid = 0;
    let totalShare = 0;

    const personalExpenses = expenses
      .filter((e) => {
        const paidByMe = myMemberIds.has(e.paid_by);
        const splitIncludesMe = splits.some(
          (s) => s.expense_id === e.id && myMemberIds.has(s.member_id)
        );
        return paidByMe || splitIncludesMe;
      })
      .map((e) => {
        const paidByMe = myMemberIds.has(e.paid_by);
        const mySplitRow = splits.find(
          (s) => s.expense_id === e.id && myMemberIds.has(s.member_id)
        );
        const myShare = mySplitRow ? Number(mySplitRow.amount) : 0;
        const tripCurrency = tripById[e.trip_id]?.currency ?? "INR";
        if (paidByMe) totalPaid += Number(e.amount_in_base);
        totalShare += myShare;
        return {
          expense: e,
          tripName: tripById[e.trip_id]?.name ?? "Trip",
          currency: tripCurrency,
          paidByMe,
          myShare,
        };
      });

    return {
      hostedTrips,
      joinedTrips,
      totalPaid: Math.round(totalPaid * 100) / 100,
      totalShare: Math.round(totalShare * 100) / 100,
      netPosition: Math.round((totalPaid - totalShare) * 100) / 100,
      personalExpenses,
    };
  }, [data, user?.id]);

  async function handleUpdatePassword(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !user?.email) return;
    setPasswordStatus(null);

    if (newPassword.length < 6) {
      setPasswordStatus({
        tone: "err",
        text: "New password must be at least 6 characters.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ tone: "err", text: "Passwords do not match." });
      return;
    }

    setSavingPassword(true);
    try {
      // Verify existing password when user already has email/password auth
      if (hasEmailProvider || passwordAddedLocally) {
        if (!currentPassword) {
          throw new Error("Enter your current password to confirm this change.");
        }
        const { error: reauthErr } = await supabase.auth.signInWithPassword({
          email: user.email,
          password: currentPassword,
        });
        if (reauthErr) {
          throw new Error("Current password is incorrect.");
        }
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) throw new Error(error.message);

      await refreshAuth();
      setPasswordAddedLocally(true);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      const msg = hasEmailProvider
        ? "Password updated in your account database."
        : "Password added! You can now sign in with Google OR email & password.";
      setPasswordStatus({ tone: "ok", text: msg });
      toast(msg, "success");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Could not update password";
      setPasswordStatus({ tone: "err", text: msg });
      toast(msg, "error");
    } finally {
      setSavingPassword(false);
    }
  }

  async function handleConfirmDeleteTrip(e: React.FormEvent) {
    e.preventDefault();
    if (!supabase || !user?.email || !deletingTrip) return;
    if (!deletePassword) {
      toast("Enter your creator password to delete this trip.", "error");
      return;
    }
    setDeletingSubmitting(true);
    try {
      const { error: authErr } = await supabase.auth.signInWithPassword({
        email: user.email,
        password: deletePassword,
      });
      if (authErr) {
        throw new Error(
          hasEmailProvider || passwordAddedLocally
            ? "Incorrect account password. Trip deletion aborted."
            : "Add a password in Security & Password above first to enable password-verified deletion."
        );
      }

      const { error: delErr } = await supabase
        .from("trips")
        .delete()
        .eq("id", deletingTrip.id)
        .eq("created_by", user.id);
      if (delErr) throw new Error(delErr.message);

      toast(`Deleted "${deletingTrip.name}" permanently.`, "info");
      setDeletingTrip(null);
      setDeletePassword("");
      await queryClient.invalidateQueries({ queryKey: ["profile-overview"] });
      await queryClient.invalidateQueries({ queryKey: ["dashboard-trips"] });
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to delete trip", "error");
    } finally {
      setDeletingSubmitting(false);
    }
  }

  if (!user) {
    return (
      <Card className="mx-auto max-w-md text-center">
        <h1 className="text-lg font-bold text-ink">Sign in required</h1>
        <p className="mt-1 text-sm text-muted">
          Sign in with your Supabase or Google account to view your personal profile.
        </p>
        <Link to="/login" className="mt-4 inline-block">
          <Button>Sign In</Button>
        </Link>
      </Card>
    );
  }

  const displayName =
    (user.user_metadata?.display_name as string | undefined) ||
    (user.user_metadata?.full_name as string | undefined) ||
    user.email?.split("@")[0] ||
    "Traveler";

  const showPasswordRequirement = !hasEmailProvider && !passwordAddedLocally;

  return (
    <div className="space-y-6">
      {/* Identity Hero */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-border bg-white p-5 shadow-sm">
        <div className="flex items-center gap-3.5">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-sky-100 text-brand">
            <UserCircle className="h-7 w-7" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-black tracking-tight text-ink">
                {displayName}
              </h1>
              {hasGoogleProvider && (
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-xs font-semibold text-emerald-700">
                  Google Linked
                </span>
              )}
              {(hasEmailProvider || passwordAddedLocally) && (
                <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-700">
                  Password Enabled
                </span>
              )}
            </div>
            <p className="text-sm text-muted">{user.email}</p>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link to="/dashboard">
            <Button variant="outline" size="sm">
              My Trips
            </Button>
          </Link>
          <Link to="/new-trip">
            <Button size="sm">Plan New Trip</Button>
          </Link>
        </div>
      </div>

      {/* Personal Spending Summary KPIs */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-sky-200 bg-gradient-to-br from-white to-sky-50">
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted">
            <span>Total You Paid</span>
            <Wallet className="h-4 w-4 text-brand" />
          </div>
          <p className="mt-2 text-3xl font-black tabular-nums text-brand">
            {isLoading ? "…" : formatMoney(summary.totalPaid, "INR")}
          </p>
          <p className="mt-1 text-xs text-muted">Across all your trips</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted">
            <span>Personal Cost Share</span>
            <Receipt className="h-4 w-4 text-accent" />
          </div>
          <p className="mt-2 text-3xl font-black tabular-nums text-ink">
            {isLoading ? "…" : formatMoney(summary.totalShare, "INR")}
          </p>
          <p className="mt-1 text-xs text-muted">Your actual trip consumption</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted">
            <span>Trips Hosted</span>
            <Compass className="h-4 w-4 text-positive" />
          </div>
          <p className="mt-2 text-3xl font-black tabular-nums text-ink">
            {summary.hostedTrips.length}
          </p>
          <p className="mt-1 text-xs text-muted">Creator controls &amp; templates</p>
        </Card>

        <Card>
          <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider text-muted">
            <span>Trips Joined</span>
            <Users className="h-4 w-4 text-purple-600" />
          </div>
          <p className="mt-2 text-3xl font-black tabular-nums text-ink">
            {summary.joinedTrips.length}
          </p>
          <p className="mt-1 text-xs text-muted">Collaborating as crew member</p>
        </Card>
      </section>

      <div className="grid gap-6 lg:grid-cols-12">
        {/* Account Password / Google Password Setup */}
        <Card className="lg:col-span-5">
          <div className="flex items-center gap-2 text-sm font-bold text-ink">
            <KeyRound className="h-4 w-4 text-brand" />
            {showPasswordRequirement
              ? "Add Account Password"
              : "Change Account Password"}
          </div>
          <p className="mt-1 text-xs text-muted">
            {showPasswordRequirement
              ? "Signed in via Google? Set a password stored securely in Supabase Auth so you can also sign in with email and verify creator deletions."
              : "Update your password directly in Supabase Auth."}
          </p>

          <form onSubmit={handleUpdatePassword} className="mt-4 space-y-3.5">
            {!showPasswordRequirement && (
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Current Password
                </label>
                <Input
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter current password"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                New Password (min 6 chars)
              </label>
              <Input
                type="password"
                required
                minLength={6}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Enter new password"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Confirm New Password
              </label>
              <Input
                type="password"
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
              />
            </div>

            {passwordStatus && (
              <div
                className={`flex items-start gap-2 rounded-xl border px-3 py-2.5 text-xs font-medium ${
                  passwordStatus.tone === "ok"
                    ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                    : "border-rose-200 bg-rose-50 text-rose-800"
                }`}
              >
                {passwordStatus.tone === "ok" ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
                )}
                <span>{passwordStatus.text}</span>
              </div>
            )}

            <Button type="submit" disabled={savingPassword} className="w-full">
              <ShieldCheck className="h-4 w-4" />
              {savingPassword
                ? "Updating..."
                : showPasswordRequirement
                  ? "Add Password to Account"
                  : "Update Password"}
            </Button>
          </form>
        </Card>

        {/* Hosted & Joined Trips with Recurring Template + Creator Delete */}
        <Card className="space-y-5 lg:col-span-7">
          <div>
            <h2 className="text-base font-bold text-ink">
              Hosted Trips ({summary.hostedTrips.length})
            </h2>
            <p className="text-xs text-muted">
              Clone any trip as a recurring template or delete trips you created (creator password verified).
            </p>
            {summary.hostedTrips.length === 0 ? (
              <p className="mt-3 rounded-xl border border-dashed border-border p-4 text-center text-xs text-muted">
                You haven&apos;t hosted a trip yet.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {summary.hostedTrips.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-surface p-3.5 sm:flex-row sm:items-center"
                  >
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-ink">{t.name}</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                            t.status === "closed"
                              ? "bg-slate-200 text-slate-700"
                              : "bg-emerald-100 text-emerald-700"
                          }`}
                        >
                          {t.status}
                        </span>
                      </div>
                      <p className="mt-0.5 text-xs text-muted">
                        {t.origin} → {t.destination} · {formatShortDate(t.start_date)} –{" "}
                        {formatShortDate(t.end_date)}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => {
                          sessionStorage.setItem("tripsplit_active_trip_id", t.id);
                          navigate("/trip", { state: { tripId: t.id } });
                        }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/new-trip?template=${t.id}`)}
                        title="Create a new recurring trip using these stops and crew"
                      >
                        <Repeat className="h-3.5 w-3.5 text-brand" />
                        Reuse Template
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="border-rose-200 text-negative hover:bg-rose-50"
                        onClick={() => {
                          setDeletingTrip(t);
                          setDeletePassword("");
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Delete
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="border-t border-border pt-4">
            <h2 className="text-base font-bold text-ink">
              Joined Trips ({summary.joinedTrips.length})
            </h2>
            {summary.joinedTrips.length === 0 ? (
              <p className="mt-2 text-xs text-muted">
                Trips you join via encrypted invite will appear here.
              </p>
            ) : (
              <div className="mt-3 space-y-2">
                {summary.joinedTrips.map((t) => (
                  <div
                    key={t.id}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-surface px-3.5 py-2.5 text-xs"
                  >
                    <div>
                      <p className="font-bold text-ink">{t.name}</p>
                      <p className="text-muted">
                        {t.origin} → {t.destination} · {formatShortDate(t.start_date)}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => navigate(`/new-trip?template=${t.id}`)}
                      >
                        <Repeat className="h-3.5 w-3.5 text-brand" />
                        Clone Template
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => {
                          sessionStorage.setItem("tripsplit_active_trip_id", t.id);
                          navigate("/trip", { state: { tripId: t.id } });
                        }}
                      >
                        Open
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Card>
      </div>

      {/* Personal Expenses Ledger */}
      <Card>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">
              Personal Expense History ({summary.personalExpenses.length})
            </h2>
            <p className="text-xs text-muted">
              Every bill you paid or participated in across all your trips
            </p>
          </div>
          <div className="rounded-xl bg-surface px-3 py-1.5 text-xs font-semibold text-ink">
            Net Balance:{" "}
            <span
              className={
                summary.netPosition >= 0 ? "text-positive" : "text-negative"
              }
            >
              {summary.netPosition >= 0 ? "+" : ""}
              {formatMoney(summary.netPosition, "INR")}
            </span>
          </div>
        </div>

        {isLoading ? (
          <div className="space-y-2">
            <div className="h-12 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-12 animate-pulse rounded-xl bg-slate-200" />
            <div className="h-12 animate-pulse rounded-xl bg-slate-200" />
          </div>
        ) : summary.personalExpenses.length === 0 ? (
          <p className="rounded-xl border border-dashed border-border py-6 text-center text-xs text-muted">
            No personal trip expenses logged yet.
          </p>
        ) : (
          <div className="space-y-2">
            {summary.personalExpenses.slice(0, 25).map(({ expense, tripName, currency, paidByMe, myShare }) => (
              <div
                key={expense.id}
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface px-4 py-2.5 text-xs"
              >
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-ink">{expense.title}</span>
                    <CategoryBadge category={expense.category} />
                    <span className="rounded-full bg-white px-2 py-0.5 font-medium text-muted">
                      {tripName}
                    </span>
                  </div>
                  <p className="mt-0.5 text-muted">
                    {formatShortDate(expense.expense_date)} ·{" "}
                    {paidByMe ? "Paid by you" : "Shared expense"}
                  </p>
                </div>
                <div className="text-right font-mono">
                  <p className="font-bold text-ink">
                    Your share: {formatMoney(myShare, currency)}
                  </p>
                  {paidByMe && (
                    <p className="text-positive">
                      Paid: {formatMoney(expense.amount_in_base, currency)}
                    </p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* Creator Password Verification Modal for Trip Deletion */}
      {deletingTrip && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4"
          onClick={() => setDeletingTrip(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-border bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-negative">
              <Lock className="h-5 w-5" />
              <h3 className="text-lg font-bold text-ink">
                Confirm Creator Trip Deletion
              </h3>
            </div>
            <p className="mt-1.5 text-xs text-muted">
              Deleting <strong>{deletingTrip.name}</strong> permanently removes all stops,
              expenses, and settlements. Verify your creator password to proceed.
            </p>
            {showPasswordRequirement && (
              <div className="mt-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                You signed in with Google without a password yet. Add a password in the{" "}
                <strong>Add Account Password</strong> box on this page first.
              </div>
            )}
            <form onSubmit={handleConfirmDeleteTrip} className="mt-4 space-y-4">
              <div>
                <label className="mb-1 block text-xs font-semibold text-ink">
                  Creator Account Password
                </label>
                <Input
                  type="password"
                  required
                  value={deletePassword}
                  onChange={(e) => setDeletePassword(e.target.value)}
                  placeholder="Enter your TripSplit password"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setDeletingTrip(null)}
                >
                  Cancel
                </Button>
                <Button
                  type="submit"
                  variant="danger"
                  disabled={deletingSubmitting || showPasswordRequirement}
                >
                  {deletingSubmitting ? "Deleting..." : "Verify & Delete Trip"}
                </Button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
