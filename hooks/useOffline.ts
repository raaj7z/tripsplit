"use client";

import { useCallback, useEffect, useState } from "react";
import {
  getQueuedExpenses,
  removeQueuedExpense,
  type QueuedExpensePayload,
} from "@/lib/offline-queue";
import { createClient } from "@/lib/supabase/client";

export function useOffline(tripId?: string, onFlushed?: () => void) {
  const [isOffline, setIsOffline] = useState(false);
  const [queuedCount, setQueuedCount] = useState(0);
  const [syncing, setSyncing] = useState(false);

  const refreshQueueCount = useCallback(async () => {
    try {
      const items = await getQueuedExpenses(tripId);
      setQueuedCount(items.length);
    } catch {
      // IndexedDB unavailable
    }
  }, [tripId]);

  const flushQueue = useCallback(async () => {
    const supabase = createClient();
    if (!supabase || (typeof navigator !== "undefined" && !navigator.onLine)) {
      return 0;
    }
    const items: QueuedExpensePayload[] = await getQueuedExpenses(tripId);
    if (items.length === 0) return 0;

    setSyncing(true);
    let synced = 0;
    try {
      for (const item of items) {
        const { data: exp, error } = await supabase
          .from("expenses")
          .insert({
            trip_id: item.trip_id,
            title: item.title,
            amount: item.amount,
            currency: item.currency,
            amount_in_base: item.amount_in_base,
            category: item.category,
            expense_date: item.expense_date,
            paid_by: item.paid_by,
            split_type: item.split_type,
            is_fixed_cost: item.is_fixed_cost,
            notes: item.notes,
          })
          .select("id")
          .single();

        if (!error && exp) {
          if (item.splits.length > 0) {
            await supabase.from("expense_splits").insert(
              item.splits.map((s) => ({
                expense_id: exp.id,
                member_id: s.member_id,
                amount: s.amount,
                override_eligible: s.override_eligible,
              }))
            );
          }
          await removeQueuedExpense(item.id);
          synced++;
        }
      }
      await refreshQueueCount();
      if (synced > 0) onFlushed?.();
    } finally {
      setSyncing(false);
    }
    return synced;
  }, [tripId, onFlushed, refreshQueueCount]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setIsOffline(!navigator.onLine);
    refreshQueueCount();

    const handleOffline = () => setIsOffline(true);
    const handleOnline = () => {
      setIsOffline(false);
      void flushQueue();
    };

    window.addEventListener("offline", handleOffline);
    window.addEventListener("online", handleOnline);
    return () => {
      window.removeEventListener("offline", handleOffline);
      window.removeEventListener("online", handleOnline);
    };
  }, [flushQueue, refreshQueueCount]);

  return { isOffline, queuedCount, syncing, refreshQueueCount, flushQueue };
}
