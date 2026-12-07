"use client";

import { WifiOff, RefreshCw } from "lucide-react";

export function OfflineBanner({
  isOffline,
  queuedCount,
  syncing,
  onSync,
}: {
  isOffline: boolean;
  queuedCount: number;
  syncing?: boolean;
  onSync?: () => void;
}) {
  if (!isOffline && queuedCount === 0 && !syncing) return null;

  return (
    <div className="no-print mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-medium text-amber-900">
      <div className="flex items-center gap-2">
        <WifiOff className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          {isOffline
            ? `You are offline. New expenses are queued locally (${queuedCount} pending).`
            : syncing
              ? `Back online — syncing ${queuedCount} queued expense(s)...`
              : `${queuedCount} offline expense(s) ready to sync.`}
        </span>
      </div>
      {!isOffline && queuedCount > 0 && onSync && (
        <button
          onClick={onSync}
          disabled={syncing}
          className="inline-flex items-center gap-1 rounded-lg bg-amber-600 px-2.5 py-1 text-white hover:bg-amber-700 disabled:opacity-50"
        >
          <RefreshCw className={`h-3 w-3 ${syncing ? "animate-spin" : ""}`} />
          Sync now
        </button>
      )}
    </div>
  );
}
