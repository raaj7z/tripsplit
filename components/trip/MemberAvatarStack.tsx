"use client";

import type { TripMember } from "@/types";
import type { PresenceMember } from "@/hooks/usePresence";
import { getInitials, getMemberColor } from "@/lib/utils";

export function MemberAvatarStack({
  members,
  onlineUsers = [],
}: {
  members: TripMember[];
  onlineUsers?: PresenceMember[];
}) {
  const activeMembers = members.filter((m) => !m.left_at);
  const onlineNames = onlineUsers.map((u) => u.name);

  return (
    <div className="flex items-center gap-2.5">
      <div className="flex -space-x-2">
        {activeMembers.slice(0, 6).map((m) => {
          const isOnline =
            onlineUsers.some((u) => u.user_id === m.user_id || u.name === m.display_name);
          return (
            <div
              key={m.id}
              title={`${m.display_name}${isOnline ? " (online)" : ""}`}
              style={{ backgroundColor: getMemberColor(m.id) }}
              className="relative flex h-8 w-8 items-center justify-center rounded-full border-2 border-white text-xs font-bold text-white shadow-sm"
            >
              {getInitials(m.display_name)}
              {isOnline && (
                <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-white bg-positive" />
              )}
            </div>
          );
        })}
        {activeMembers.length > 6 && (
          <div className="flex h-8 w-8 items-center justify-center rounded-full border-2 border-white bg-slate-200 text-xs font-bold text-ink">
            +{activeMembers.length - 6}
          </div>
        )}
      </div>
      {onlineNames.length > 0 && (
        <span className="hidden text-xs font-medium text-muted sm:inline">
          {onlineNames.slice(0, 2).join(" & ")}
          {onlineNames.length > 2 ? ` +${onlineNames.length - 2}` : ""} here now
        </span>
      )}
    </div>
  );
}
