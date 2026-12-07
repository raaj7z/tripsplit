"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type { ActivityFeedItem } from "@/types";

export function useActivityFeed(
  tripId: string,
  initialFeed: ActivityFeedItem[] = []
) {
  const [events, setEvents] = useState<ActivityFeedItem[]>(initialFeed);

  useEffect(() => {
    setEvents(initialFeed);
  }, [initialFeed]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase || !tripId || tripId === "demo-rajasthan") return;

    const channel = supabase
      .channel(`activity:${tripId}`)
      .on("broadcast", { event: "activity" }, ({ payload }) => {
        if (payload) {
          setEvents((prev) => [payload as ActivityFeedItem, ...prev].slice(0, 20));
        }
      })
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tripId]);

  const broadcastEvent = useCallback(
    async (
      actorName: string,
      eventType: ActivityFeedItem["event_type"],
      payload: Record<string, unknown>
    ) => {
      const item: ActivityFeedItem = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        trip_id: tripId,
        actor_name: actorName,
        event_type: eventType,
        payload,
        created_at: new Date().toISOString(),
      };
      setEvents((prev) => [item, ...prev].slice(0, 20));

      const supabase = createClient();
      if (!supabase || tripId === "demo-rajasthan") return item;

      await supabase.from("activity_feed").insert({
        trip_id: tripId,
        actor_name: actorName,
        event_type: eventType,
        payload,
      });

      const channel = supabase.channel(`activity:${tripId}`);
      await channel.send({
        type: "broadcast",
        event: "activity",
        payload: item,
      });
      return item;
    },
    [tripId]
  );

  return { events, setEvents, broadcastEvent };
}
