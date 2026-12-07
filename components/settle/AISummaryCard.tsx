"use client";

import { useEffect, useState } from "react";
import { Sparkles } from "lucide-react";

export function AISummaryCard({
  payload,
}: {
  payload: {
    tripName: string;
    origin: string;
    destination: string;
    days: number;
    memberCount: number;
    currency: string;
    totalSpend: number;
    categoryTotals: { category: string; amount: number; pct: number }[];
    topPayer: { name: string; amount: number } | null;
    lowestConsumer: { name: string; amount: number } | null;
    transactionCount: number;
  };
}) {
  const [summary, setSummary] = useState<string>("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch("/api/trip-summary", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    })
      .then((res) => res.json())
      .then((data: { summary?: string }) => {
        if (active) setSummary(data.summary ?? "");
      })
      .catch(() => {
        if (active) {
          setSummary(
            `${payload.days}-day ${payload.tripName} across ${payload.memberCount} travelers totaled ${payload.currency} ${payload.totalSpend.toLocaleString("en-IN")} and settles in ${payload.transactionCount} transfer(s).`
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [JSON.stringify(payload)]);

  return (
    <div className="rounded-2xl border border-sky-200 bg-gradient-to-br from-sky-50 via-white to-orange-50 p-6 shadow-sm">
      <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-brand">
        <Sparkles className="h-4 w-4 text-accent" />
        AI Trip Wrap-Up
      </div>
      {loading ? (
        <div className="mt-3 space-y-2">
          <div className="h-4 w-3/4 animate-pulse rounded bg-sky-100" />
          <div className="h-4 w-2/3 animate-pulse rounded bg-sky-100" />
        </div>
      ) : (
        <p className="mt-2.5 text-base italic leading-relaxed text-ink">
          “{summary}”
        </p>
      )}
    </div>
  );
}
