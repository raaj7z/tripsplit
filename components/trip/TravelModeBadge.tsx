import { TRAVEL_MODES } from "@/lib/utils";
import type { TravelMode } from "@/types";

export function TravelModeBadge({ mode }: { mode: TravelMode | null }) {
  if (!mode) return null;
  const info = TRAVEL_MODES[mode] ?? TRAVEL_MODES.car;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${info.pillClass}`}
    >
      <span>{info.emoji}</span>
      <span>{info.label}</span>
    </span>
  );
}
