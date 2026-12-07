import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { ExpenseCategory, TravelMode } from "@/types";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const TRAVEL_MODES: Record<
  TravelMode,
  { label: string; emoji: string; color: string; pillClass: string }
> = {
  car: {
    label: "Car",
    emoji: "🚗",
    color: "#F97316",
    pillClass: "bg-orange-100 text-orange-700",
  },
  bus: {
    label: "Bus",
    emoji: "🚌",
    color: "#3B82F6",
    pillClass: "bg-blue-100 text-blue-700",
  },
  train: {
    label: "Train",
    emoji: "🚂",
    color: "#8B5CF6",
    pillClass: "bg-purple-100 text-purple-700",
  },
  flight: {
    label: "Flight",
    emoji: "✈️",
    color: "#EC4899",
    pillClass: "bg-pink-100 text-pink-700",
  },
  bike: {
    label: "Bike",
    emoji: "🚲",
    color: "#84CC16",
    pillClass: "bg-lime-100 text-lime-700",
  },
  walk: {
    label: "Walk",
    emoji: "🚶",
    color: "#22C55E",
    pillClass: "bg-green-100 text-green-700",
  },
};

export const EXPENSE_CATEGORIES: Record<
  ExpenseCategory,
  { label: string; emoji: string; color: string; barClass: string; badgeClass: string }
> = {
  stay: {
    label: "Stay",
    emoji: "🏨",
    color: "#0EA5E9",
    barClass: "bg-sky-500",
    badgeClass: "bg-sky-100 text-sky-700",
  },
  food: {
    label: "Food",
    emoji: "🍜",
    color: "#F97316",
    barClass: "bg-orange-500",
    badgeClass: "bg-orange-100 text-orange-700",
  },
  transport: {
    label: "Transport",
    emoji: "🚌",
    color: "#8B5CF6",
    barClass: "bg-purple-500",
    badgeClass: "bg-purple-100 text-purple-700",
  },
  activities: {
    label: "Activities",
    emoji: "🎪",
    color: "#22C55E",
    barClass: "bg-green-500",
    badgeClass: "bg-green-100 text-green-700",
  },
  shopping: {
    label: "Shopping",
    emoji: "🛍️",
    color: "#EC4899",
    barClass: "bg-pink-500",
    badgeClass: "bg-pink-100 text-pink-700",
  },
  other: {
    label: "Other",
    emoji: "📦",
    color: "#64748B",
    barClass: "bg-slate-400",
    badgeClass: "bg-slate-100 text-slate-700",
  },
};

export const AVATAR_COLORS = [
  "#0EA5E9",
  "#F97316",
  "#8B5CF6",
  "#22C55E",
  "#EC4899",
  "#14B8A6",
  "#EAB308",
  "#6366F1",
];

export function getMemberColor(idOrName: string): string {
  let hash = 0;
  for (let i = 0; i < idOrName.length; i++) {
    hash = idOrName.charCodeAt(i) + ((hash << 5) - hash);
  }
  return AVATAR_COLORS[Math.abs(hash) % AVATAR_COLORS.length];
}

export function getInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("") || "?";
}

export function formatShortDate(dateStr: string): string {
  try {
    const isDateOnly = /^\d{4}-\d{2}-\d{2}$/.test(dateStr);
    const d = isDateOnly ? new Date(`${dateStr}T12:00:00Z`) : new Date(dateStr);
    return d.toLocaleDateString("en-IN", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    });
  } catch {
    return dateStr;
  }
}

export function formatRelativeTime(dateStr: string): string {
  const diffMs = Date.now() - new Date(dateStr).getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "just now";
  if (mins < 60) return `${mins}m ago`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return `${hrs}h ago`;
  return `${Math.floor(hrs / 24)}d ago`;
}

/**
 * Explicitly blurs any focused form control so soft keyboards on iOS/Android
 * dismiss reliably on navigation, Back presses, tab changes, or submits.
 */
export function dismissMobileKeyboard(): void {
  if (typeof document === "undefined") return;
  const active = document.activeElement;
  if (active instanceof HTMLElement && active !== document.body) {
    active.blur();
  }
}

const ALPHA_INVITE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ";

/**
 * Generates an easy-to-read 4 or 5 letter alphabetical invite code (A-Z).
 */
export function generateRandomAlphaCode(length = 5): string {
  const safeLen = Math.min(6, Math.max(4, length));
  let out = "";
  for (let i = 0; i < safeLen; i += 1) {
    const idx = Math.floor(Math.random() * ALPHA_INVITE_CHARS.length);
    out += ALPHA_INVITE_CHARS[idx];
  }
  return out;
}
