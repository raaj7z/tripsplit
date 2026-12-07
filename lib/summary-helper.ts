export interface SummaryRequestBody {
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
}

function clampText(val: unknown, maxLen: number, fallback = ""): string {
  if (typeof val !== "string") return fallback;
  return val.replace(/[\r\n\t]+/g, " ").trim().slice(0, maxLen) || fallback;
}

function clampNum(val: unknown, min = 0): number {
  const n = Number(val);
  if (!Number.isFinite(n) || n < min) return min;
  return Math.round(n * 100) / 100;
}

export function sanitizeSummaryInput(raw: unknown): SummaryRequestBody {
  const obj = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;
  const rawCats = Array.isArray(obj.categoryTotals) ? obj.categoryTotals.slice(0, 12) : [];
  const topRaw =
    obj.topPayer && typeof obj.topPayer === "object"
      ? (obj.topPayer as Record<string, unknown>)
      : null;
  const lowRaw =
    obj.lowestConsumer && typeof obj.lowestConsumer === "object"
      ? (obj.lowestConsumer as Record<string, unknown>)
      : null;

  return {
    tripName: clampText(obj.tripName, 80, "Group Trip"),
    origin: clampText(obj.origin, 60, "Origin"),
    destination: clampText(obj.destination, 60, "Destination"),
    days: Math.max(1, Math.min(365, Math.round(clampNum(obj.days, 1)))),
    memberCount: Math.max(1, Math.min(200, Math.round(clampNum(obj.memberCount, 1)))),
    currency: clampText(obj.currency, 5, "INR"),
    totalSpend: clampNum(obj.totalSpend, 0),
    categoryTotals: rawCats.map((c) => {
      const cat = (c && typeof c === "object" ? c : {}) as Record<string, unknown>;
      return {
        category: clampText(cat.category, 30, "Other"),
        amount: clampNum(cat.amount, 0),
        pct: Math.min(100, clampNum(cat.pct, 0)),
      };
    }),
    topPayer: topRaw
      ? {
          name: clampText(topRaw.name, 50, "Member"),
          amount: clampNum(topRaw.amount, 0),
        }
      : null,
    lowestConsumer: lowRaw
      ? {
          name: clampText(lowRaw.name, 50, "Member"),
          amount: clampNum(lowRaw.amount, 0),
        }
      : null,
    transactionCount: Math.max(0, Math.round(clampNum(obj.transactionCount, 0))),
  };
}

export function buildDeterministicFallback(body: SummaryRequestBody): string {
  const topCats = [...body.categoryTotals]
    .sort((a, b) => b.amount - a.amount)
    .slice(0, 2);
  const topCatText =
    topCats.length >= 2
      ? `${topCats[0].category} and ${topCats[1].category} accounted for ${Math.round(topCats[0].pct + topCats[1].pct)}% of spend`
      : topCats[0]
        ? `${topCats[0].category} led spending at ${Math.round(topCats[0].pct)}%`
        : "Expenses were evenly distributed";

  const payerPart = body.topPayer
    ? `${body.topPayer.name} was the top payer (${body.currency} ${body.topPayer.amount.toLocaleString("en-IN")})`
    : "Group payments were balanced";

  const consumerPart = body.lowestConsumer
    ? `, while ${body.lowestConsumer.name} consumed the least (${body.currency} ${body.lowestConsumer.amount.toLocaleString("en-IN")})`
    : "";

  return `${body.days}-day ${body.tripName} (${body.origin} → ${body.destination}) across ${body.memberCount} travelers totaled ${body.currency} ${body.totalSpend.toLocaleString("en-IN")}. ${topCatText}. ${payerPart}${consumerPart}, settling cleanly in ${body.transactionCount} transaction(s).`;
}
