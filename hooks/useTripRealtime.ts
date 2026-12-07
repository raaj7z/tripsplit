"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createClient } from "@/lib/supabase/client";

export function useTripRealtime(tripId: string) {
  const queryClient = useQueryClient();

  useEffect(() => {
    const invalidate = () => {
      queryClient.invalidateQueries({ queryKey: ["trip", tripId] });
    };

    const handleVisibility = () => {
      if (!document.hidden) invalidate();
    };
    document.addEventListener("visibilitychange", handleVisibility);

    const supabase = createClient();
    if (!supabase || !tripId || tripId === "demo-rajasthan") {
      return () => {
        document.removeEventListener("visibilitychange", handleVisibility);
      };
    }

    const channel = supabase
      .channel(`db-trip:${tripId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expenses", filter: `trip_id=eq.${tripId}` },
        invalidate
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "expense_splits" },
        invalidate
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "stops", filter: `trip_id=eq.${tripId}` },
        invalidate
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trip_members", filter: `trip_id=eq.${tripId}` },
        invalidate
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trips", filter: `id=eq.${tripId}` },
        invalidate
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "trip_messages", filter: `trip_id=eq.${tripId}` },
        invalidate
      )
      .subscribe();

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      supabase.removeChannel(channel);
    };
  }, [tripId, queryClient]);
}
