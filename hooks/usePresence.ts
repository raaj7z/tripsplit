"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { getMemberColor } from "@/lib/utils";

export interface PresenceMember {
  user_id: string;
  name: string;
  avatar_color: string;
}

export function usePresence(
  tripId: string,
  currentUser: { id: string; name: string } | null
) {
  const [onlineUsers, setOnlineUsers] = useState<PresenceMember[]>([]);

  useEffect(() => {
    const supabase = createClient();
    if (!supabase || !tripId || !currentUser || tripId === "demo-rajasthan") {
      return;
    }

    const channel = supabase.channel(`trip:${tripId}`, {
      config: { presence: { key: currentUser.id } },
    });

    channel
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState<PresenceMember>();
        const users: PresenceMember[] = [];
        const seen = new Set<string>();
        Object.values(state).forEach((presences) => {
          presences.forEach((p) => {
            if (!seen.has(p.user_id)) {
              seen.add(p.user_id);
              users.push(p);
            }
          });
        });
        setOnlineUsers(users);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          await channel.track({
            user_id: currentUser.id,
            name: currentUser.name,
            avatar_color: getMemberColor(currentUser.id),
          });
        }
      });

    return () => {
      supabase.removeChannel(channel);
    };
  }, [tripId, currentUser?.id, currentUser?.name]);

  return onlineUsers;
}
