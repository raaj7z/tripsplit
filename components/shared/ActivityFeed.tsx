"use client";

import type { ActivityFeedItem } from "@/types";
import { formatRelativeTime } from "@/lib/utils";
import { Bell, Receipt, MapPin, UserPlus, UserMinus, CheckCircle2, Trash2 } from "lucide-react";

function describeEvent(item: ActivityFeedItem): string {
  const p = item.payload ?? {};
  switch (item.event_type) {
    case "expense_added":
      return `logged ${p.currency ?? "₹"}${p.amount ?? ""} for ${p.title ?? "an expense"}`;
    case "expense_edited":
      return `updated expense ${p.title ?? ""}`;
    case "expense_deleted":
      return `removed expense ${p.title ?? ""}`;
    case "stop_added":
      return `added stop ${p.name ?? ""}`;
    case "stop_updated":
      return `updated route leg ${p.name ?? ""}`;
    case "member_joined":
      return `joined the trip${p.note ? ` (${p.note})` : ""}`;
    case "member_left":
      return `updated status for ${p.name ?? "a member"}`;
    case "trip_closed":
      return "closed the trip & finalized settlements";
    default:
      return "updated trip details";
  }
}

function EventIcon({ type }: { type: string }) {
  switch (type) {
    case "expense_added":
    case "expense_edited":
      return <Receipt className="h-3.5 w-3.5 text-brand" />;
    case "expense_deleted":
      return <Trash2 className="h-3.5 w-3.5 text-negative" />;
    case "stop_added":
    case "stop_updated":
      return <MapPin className="h-3.5 w-3.5 text-accent" />;
    case "member_joined":
      return <UserPlus className="h-3.5 w-3.5 text-positive" />;
    case "member_left":
      return <UserMinus className="h-3.5 w-3.5 text-amber-600" />;
    case "trip_closed":
      return <CheckCircle2 className="h-3.5 w-3.5 text-purple-600" />;
    default:
      return <Bell className="h-3.5 w-3.5 text-brand" />;
  }
}

export function ActivityFeed({ events }: { events: ActivityFeedItem[] }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border border-border bg-white p-4">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-muted">
          <Bell className="h-3.5 w-3.5 text-brand" />
          Trip Notifications
        </div>
        <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-brand">
          {events.length} update{events.length === 1 ? "" : "s"}
        </span>
      </div>
      {events.length === 0 ? (
        <p className="text-xs text-muted">
          No notifications yet — add a stop, member, or expense to see instant updates.
        </p>
      ) : (
        <div className="max-h-52 space-y-2 overflow-y-auto pr-1">
          {events.slice(0, 20).map((ev, idx) => (
            <div
              key={ev.id}
              className={`flex items-center justify-between gap-3 rounded-lg px-3 py-2 text-xs ${
                idx === 0
                  ? "border border-sky-200 bg-sky-50/70"
                  : "bg-surface"
              }`}
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white shadow-sm">
                  <EventIcon type={ev.event_type} />
                </span>
                <p className="truncate text-ink">
                  <span className="font-semibold">{ev.actor_name}</span>{" "}
                  {describeEvent(ev)}
                </p>
              </div>
              <span className="shrink-0 text-xs text-muted">
                {formatRelativeTime(ev.created_at)}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
