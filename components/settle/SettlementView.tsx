"use client";

import { useEffect, useMemo, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { Link } from "react-router-dom";
import {
  Copy,
  Download,
  Printer,
  Lock,
  ArrowRight,
  CheckCircle2,
  Check,
} from "lucide-react";
import type { Expense, ExpenseSplit, Trip, TripMember } from "@/types";
import { computeNetBalances, minimizeTransactions } from "@/lib/settlement";
import { formatMoney } from "@/lib/currency";
import { buildExpensesCsv, downloadCsv } from "@/lib/export";
import { EXPENSE_CATEGORIES, formatShortDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/primitives";
import { ShareButton } from "@/components/shared/ShareButton";
import { useToast } from "@/components/providers";
import { SettlementCharts } from "./SettlementCharts";
import { AISummaryCard } from "./AISummaryCard";

export function SettlementView({
  trip,
  members,
  expenses,
  splits,
  readOnly = false,
  showAiSummary = true,
  onCloseTrip,
  onReopenTrip,
}: {
  trip: Trip;
  members: TripMember[];
  expenses: Expense[];
  splits: ExpenseSplit[];
  readOnly?: boolean;
  showAiSummary?: boolean;
  onCloseTrip?: () => Promise<void>;
  onReopenTrip?: () => Promise<void>;
}) {
  const { toast } = useToast();

  const paidStorageKey = `tripsplit_paid_txns_${trip.id}`;
  const [paidMap, setPaidMap] = useState<Record<string, boolean>>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = localStorage.getItem(`tripsplit_paid_txns_${trip.id}`);
      return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    try {
      const raw = localStorage.getItem(paidStorageKey);
      setPaidMap(raw ? (JSON.parse(raw) as Record<string, boolean>) : {});
    } catch {
      setPaidMap({});
    }
  }, [paidStorageKey]);

  function togglePaid(txnKey: string) {
    setPaidMap((prev) => {
      const next = { ...prev, [txnKey]: !prev[txnKey] };
      try {
        localStorage.setItem(paidStorageKey, JSON.stringify(next));
      } catch {
        // ignore storage quota errors
      }
      if (next[txnKey]) {
        toast("Settlement marked as PAID!", "success");
      }
      return next;
    });
  }

  const totalSpend = useMemo(
    () => expenses.reduce((sum, e) => sum + Number(e.amount_in_base), 0),
    [expenses]
  );

  const days = useMemo(() => {
    const start = new Date(trip.start_date).getTime();
    const end = new Date(trip.end_date).getTime();
    return Math.max(1, Math.round((end - start) / 86400000) + 1);
  }, [trip.start_date, trip.end_date]);

  const netBalances = useMemo(
    () => computeNetBalances(expenses, splits),
    [expenses, splits]
  );

  const transactions = useMemo(
    () => minimizeTransactions(netBalances, members),
    [netBalances, members]
  );

  const memberStats = useMemo(() => {
    return members.map((m) => {
      const paid = expenses
        .filter((e) => e.paid_by === m.id)
        .reduce((s, e) => s + Number(e.amount_in_base), 0);
      const consumed = splits
        .filter((s) => s.member_id === m.id)
        .reduce((s, sp) => s + Number(sp.amount), 0);
      const net = Math.round((paid - consumed) * 100) / 100;
      return { member: m, paid, consumed, net };
    });
  }, [members, expenses, splits]);

  const categoryData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      map[e.category] = (map[e.category] ?? 0) + Number(e.amount_in_base);
    }
    return Object.entries(map).map(([key, value]) => {
      const info =
        EXPENSE_CATEGORIES[key as keyof typeof EXPENSE_CATEGORIES] ??
        EXPENSE_CATEGORIES.other;
      return {
        name: info.label,
        value: Math.round(value * 100) / 100,
        color: info.color,
      };
    });
  }, [expenses]);

  const dayData = useMemo(() => {
    const map: Record<string, number> = {};
    for (const e of expenses) {
      map[e.expense_date] =
        (map[e.expense_date] ?? 0) + Number(e.amount_in_base);
    }
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, amount]) => ({
        date: formatShortDate(date),
        amount: Math.round(amount * 100) / 100,
      }));
  }, [expenses]);

  const topPayer = useMemo(() => {
    const sorted = [...memberStats].sort((a, b) => b.paid - a.paid);
    return sorted[0]
      ? { name: sorted[0].member.display_name, amount: sorted[0].paid }
      : null;
  }, [memberStats]);

  const lowestConsumer = useMemo(() => {
    const sorted = [...memberStats].sort((a, b) => a.consumed - b.consumed);
    return sorted[0]
      ? { name: sorted[0].member.display_name, amount: sorted[0].consumed }
      : null;
  }, [memberStats]);

  const sharePlanText = useMemo(() => {
    if (transactions.length === 0) {
      return `${trip.name} is completely settled! Total spend: ${formatMoney(totalSpend, trip.currency)}`;
    }
    const lines = transactions.map(
      (t) => `${t.fromName} pays ${t.toName} ${formatMoney(t.amount, trip.currency)}`
    );
    return `${trip.name} Settlement Plan (Total ${formatMoney(totalSpend, trip.currency)}):\n${lines.join("\n")}`;
  }, [transactions, trip.name, trip.currency, totalSpend]);

  async function copyLine(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([10, 40, 10]);
      }
      toast("Copied transaction!", "success");
    } catch {
      toast("Could not copy", "error");
    }
  }

  function handleExportCsv() {
    const csv = buildExpensesCsv(expenses, splits, members, trip.currency);
    const slug = trip.name.toLowerCase().replace(/[^a-z0-9]+/g, "-");
    downloadCsv(`${slug}-expenses.csv`, csv);
    toast("Downloaded CSV export", "success");
  }

  if (trip.status !== "closed") {
    if (readOnly) {
      return (
        <div className="relative">
          <Card className="pointer-events-none select-none blur-sm opacity-60">
            <h3 className="mb-3 text-base font-bold text-ink">
              Live Minimum-Transaction Settlement Preview
            </h3>
            <div className="space-y-2.5">
              {(transactions.length > 0
                ? transactions
                : [
                    {
                      fromId: "a",
                      fromName: "Member A",
                      toId: "b",
                      toName: "Member B",
                      amount: 1200,
                    },
                  ]
              ).map((txn, idx) => (
                <div
                  key={`${txn.fromId}-${txn.toId}-${idx}`}
                  className="flex items-center justify-between rounded-xl border border-border bg-surface px-4 py-3 text-sm font-semibold"
                >
                  <span>
                    {txn.fromName} → {txn.toName}
                  </span>
                  <span className="font-mono font-black">
                    {formatMoney(txn.amount, trip.currency)}
                  </span>
                </div>
              ))}
            </div>
          </Card>
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="max-w-sm rounded-2xl border border-border bg-white/90 p-5 text-center shadow-xl backdrop-blur-md">
              <Lock className="mx-auto h-6 w-6 text-brand" />
              <p className="mt-2 text-sm font-bold text-ink">
                Want to see who owes what? Join the trip to unlock the settlement.
              </p>
              <Link to="/join" className="mt-4 inline-block">
                <Button size="sm">Join Trip</Button>
              </Link>
            </div>
          </div>
        </div>
      );
    }
    return (
      <Card className="text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-orange-50 text-accent">
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="mt-3 text-lg font-bold text-ink">
          Trip Is Still Active
        </h2>
        <p className="mx-auto mt-1 max-w-md text-sm text-muted">
          Close the trip when everyone has finished logging expenses to unlock
          the end-of-trip analytics, AI wrap-up, and minimum-transaction
          settlement plan.
        </p>
        {!readOnly && onCloseTrip && (
          <Button
            variant="accent"
            size="lg"
            className="mt-5"
            onClick={onCloseTrip}
          >
            Close Trip & Generate Settlement Plan
          </Button>
        )}
      </Card>
    );
  }

  const budgetPct =
    trip.budget && trip.budget > 0
      ? Math.min(100, Math.round((totalSpend / Number(trip.budget)) * 100))
      : null;

  return (
    <div className="space-y-6">
      {/* Header Actions */}
      <div className="no-print flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-semibold text-slate-700">
            Trip Closed · Final Settlement
          </span>
          <h2 className="mt-1 text-xl font-black tracking-tight text-ink">
            End-of-Trip Analytics & Settlement
          </h2>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ShareButton
            title={`${trip.name} Settlement`}
            text={sharePlanText}
            label="Share Plan"
          />
          <Button variant="outline" size="sm" onClick={handleExportCsv}>
            <Download className="h-3.5 w-3.5" />
            Export CSV
          </Button>
          <Button variant="outline" size="sm" onClick={() => window.print()}>
            <Printer className="h-3.5 w-3.5" />
            Print Report
          </Button>
          {!readOnly && onReopenTrip && (
            <Button variant="ghost" size="sm" onClick={onReopenTrip}>
              Reopen Trip
            </Button>
          )}
        </div>
      </div>

      {/* AI Trip Summary Hero (hidden when AI is disabled by admin) */}
      {showAiSummary && (
        <AISummaryCard
          payload={{
            tripName: trip.name,
            origin: trip.origin,
            destination: trip.destination,
            days,
            memberCount: members.length,
            currency: trip.currency,
            totalSpend: Math.round(totalSpend * 100) / 100,
            categoryTotals: categoryData.map((c) => ({
              category: c.name,
              amount: c.value,
              pct: totalSpend > 0 ? (c.value / totalSpend) * 100 : 0,
            })),
            topPayer,
            lowestConsumer,
            transactionCount: transactions.length,
          }}
        />
      )}

      {/* Optional Budget Progress */}
      {trip.budget && Number(trip.budget) > 0 && budgetPct !== null && (
        <Card>
          <div className="flex items-center justify-between text-xs font-semibold">
            <span className="text-ink">Budget Tracker</span>
            <span className="tabular-nums text-muted">
              {formatMoney(totalSpend, trip.currency)} /{" "}
              {formatMoney(Number(trip.budget), trip.currency)} (
              {Math.round((totalSpend / Number(trip.budget)) * 100)}%)
            </span>
          </div>
          <div className="mt-2 h-3 w-full overflow-hidden rounded-full bg-slate-100">
            <div
              className={`h-full rounded-full transition-all ${
                totalSpend / Number(trip.budget) < 0.8
                  ? "bg-positive"
                  : totalSpend <= Number(trip.budget)
                    ? "bg-amber-500"
                    : "bg-negative"
              }`}
              style={{ width: `${budgetPct}%` }}
            />
          </div>
        </Card>
      )}

      {/* 4-Quadrant KPI Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Card>
          <p className="text-xs font-semibold text-muted">Total Trip Cost</p>
          <p className="mt-1 text-2xl font-black tabular-nums text-brand">
            {formatMoney(totalSpend, trip.currency)}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold text-muted">Per-Person Avg</p>
          <p className="mt-1 text-2xl font-black tabular-nums text-ink">
            {formatMoney(
              members.length > 0 ? totalSpend / members.length : 0,
              trip.currency
            )}
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold text-muted">Trip Duration</p>
          <p className="mt-1 text-2xl font-black tabular-nums text-ink">
            {days} days
          </p>
        </Card>
        <Card>
          <p className="text-xs font-semibold text-muted">Min Transfers</p>
          <p className="mt-1 text-2xl font-black tabular-nums text-accent">
            {transactions.length}
          </p>
        </Card>
      </div>

      {/* Settlement Plan (Ghost-blurred when read-only; stamped when PAID) */}
      <div className="relative">
        <Card className={readOnly ? "pointer-events-none select-none blur-sm opacity-60" : ""}>
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="text-base font-bold text-ink">
                Minimum-Transaction Settlement Plan
              </h3>
              <p className="text-xs text-muted">
                Greedy net-balance minimization — circular debts collapsed automatically
              </p>
            </div>
          </div>

          {transactions.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-green-50 p-4 text-sm font-semibold text-green-800">
              <CheckCircle2 className="h-5 w-5 text-positive" />
              All balances are already settled at zero!
            </div>
          ) : (
            <div className="space-y-2.5">
              {transactions.map((txn, idx) => {
                const txnKey = `${txn.fromId}-${txn.toId}`;
                const isPaid = Boolean(paidMap[txnKey]);
                const line = `${txn.fromName} pays ${txn.toName} ${formatMoney(txn.amount, trip.currency)}`;
                return (
                  <div
                    key={`${txnKey}-${idx}`}
                    className={`relative flex flex-wrap items-center justify-between gap-3 overflow-hidden rounded-xl border px-4 py-3 transition ${
                      isPaid
                        ? "border-emerald-300 bg-emerald-50/70"
                        : "border-border bg-surface"
                    }`}
                  >
                    <div className="flex items-center gap-2.5 text-sm font-semibold text-ink">
                      <span className="rounded-lg bg-red-100 px-2.5 py-1 text-red-700">
                        {txn.fromName}
                      </span>
                      <ArrowRight className="h-4 w-4 text-muted" />
                      <span className="rounded-lg bg-green-100 px-2.5 py-1 text-green-700">
                        {txn.toName}
                      </span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2.5">
                      <AnimatePresence>
                        {isPaid && (
                          <motion.div
                            initial={{ scale: 2.2, rotate: -18, opacity: 0 }}
                            animate={{ scale: 1, rotate: -6, opacity: 1 }}
                            exit={{ scale: 0.7, opacity: 0 }}
                            transition={{
                              type: "spring",
                              stiffness: 340,
                              damping: 18,
                            }}
                            className="rounded-md border-2 border-emerald-600 bg-emerald-500/15 px-2.5 py-0.5 text-xs font-black uppercase tracking-widest text-emerald-700 shadow-sm"
                          >
                            PAID
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <span className="text-lg font-black tabular-nums text-ink">
                        {formatMoney(txn.amount, trip.currency)}
                      </span>

                      {!readOnly && (
                        <button
                          type="button"
                          onClick={() => togglePaid(txnKey)}
                          className={`no-print inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-bold transition ${
                            isPaid
                              ? "border-emerald-300 bg-white text-emerald-700 hover:bg-emerald-50"
                              : "border-brand bg-brand text-white hover:bg-sky-600"
                          }`}
                        >
                          <Check className="h-3.5 w-3.5" />
                          {isPaid ? "Paid" : "Mark as Paid"}
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => copyLine(line)}
                        className="no-print rounded-lg border border-border bg-white p-2 text-muted hover:text-brand"
                        title="Copy transfer"
                      >
                        <Copy className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        {readOnly && (
          <div className="absolute inset-0 flex items-center justify-center p-4">
            <div className="max-w-sm rounded-2xl border border-border bg-white/90 p-5 text-center shadow-xl backdrop-blur-md">
              <Lock className="mx-auto h-6 w-6 text-brand" />
              <p className="mt-2 text-sm font-bold text-ink">
                Want to see who owes what? Join the trip to unlock the settlement.
              </p>
              <Link to="/join" className="mt-4 inline-block">
                <Button size="sm">Join Trip</Button>
              </Link>
            </div>
          </div>
        )}
      </div>

      {/* Charts */}
      <SettlementCharts
        categoryData={categoryData}
        dayData={dayData}
        currency={trip.currency}
      />

      {/* Paid vs Consumed Table */}
      <Card>
        <h3 className="mb-3 text-base font-bold text-ink">
          Paid vs Consumed Breakdown
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead>
              <tr className="border-b border-border text-xs uppercase text-muted">
                <th className="py-2.5 pr-4">Member</th>
                <th className="py-2.5 pr-4 text-right">Paid</th>
                <th className="py-2.5 pr-4 text-right">Consumed</th>
                <th className="py-2.5 text-right">Net Balance</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {memberStats.map(({ member, paid, consumed, net }) => (
                <tr key={member.id}>
                  <td className="py-3 pr-4 font-semibold text-ink">
                    {member.display_name}
                    {member.left_at && (
                      <span className="ml-2 rounded-full bg-slate-100 px-2 py-0.5 text-xs text-slate-600">
                        Left early
                      </span>
                    )}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                    {formatMoney(paid, trip.currency)}
                  </td>
                  <td className="py-3 pr-4 text-right font-mono tabular-nums">
                    {formatMoney(consumed, trip.currency)}
                  </td>
                  <td
                    className={`py-3 text-right font-mono font-bold tabular-nums ${
                      net > 0.01
                        ? "text-positive"
                        : net < -0.01
                          ? "text-negative"
                          : "text-muted"
                    }`}
                  >
                    {net > 0 ? "+" : ""}
                    {formatMoney(net, trip.currency)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}
