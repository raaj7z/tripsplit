"use client";

import type { ActivityFeedItem } from "@/types";
import { formatRelativeTime } from "@/lib/utils";
import { Activity } from "lucide-react";

function describeEvent(item: ActivityFeedItem): string {
  const p = item.payload ?? {};
  switch (item.event_type) {
    case "expense_added":
      return `added ${p.currency ?? "₹"}${p.amount ?? ""} for ${p.title ?? "an expense"}`;
    case "expense_edited":
      return `updated ${p.title ?? "an expense"}`;
    case "expense_deleted":
      return `removed ${p.title ?? "an expense"}`;
    case "stop_added":
      return `added stop ${p.name ?? ""}`;
    case "stop_updated":
      return `updated route stop ${p.name ?? ""}`;
    case "member_joined":
      return `joined the trip${p.note ? ` (${p.note})` : ""}`;
    case "member_left":
      return `marked ${p.name ?? "a member"} as left`;
    case "trip_closed":
      return "closed the trip & generated settlement";
    default:
      return "updated the trip";
  }
}

const DOT_COLORS: Record<string, string> = {
  expense_added: "bg-brand",
  expense_edited: "bg-sky-400",
  expense_deleted: "bg-negative",
  stop_added: "bg-accent",
  stop_updated: "bg-orange-400",
  member_joined: "bg-positive",
  member_left: "bg-slate-400",
  trip_closed: "bg-purple-500",
};

export function ActivityFeed({ events }: { events: ActivityFeedItem[] }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
          <Activity className="h-3.5 w-3.5 text-accent" />
          Live Activity Feed
        </div>
        <span className="text-[11px] text-muted">{events.length} recent</span>
      </div>
      {events.length === 0 ? (
        <p className="text-xs text-muted">
          No activity yet — add a stop or expense to see real-time updates.
        </p>
      ) : (
        <div className="max-h-44 space-y-2 overflow-y-auto pr-1">
          {events.slice(0, 20).map((ev) => (
            <div
              key={ev.id}
              className="flex items-center justify-between gap-3 rounded-lg bg-surface px-3 py-2 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span
                  className={`h-2 w-2 shrink-0 rounded-full ${DOT_COLORS[ev.event_type] ?? "bg-brand"}`}
                />
                <p className="truncate text-ink">
                  <span className="font-semibold">{ev.actor_name}</span>{" "}
                  {describeEvent(ev)}
                </p>
              </div>
              <span className="shrink-0 text-[11px] text-muted">
                {formatRelativeTime(ev.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
