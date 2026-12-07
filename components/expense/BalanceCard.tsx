import { ArrowUpRight, ArrowDownRight, Check } from "lucide-react";
import type { TripMember } from "@/types";
import type { Transaction } from "@/lib/settlement";
import { formatMoney } from "@/lib/currency";
import { useCountUp } from "@/hooks/useCountUp";
import { formatShortDate, getInitials, getMemberColor } from "@/lib/utils";

export function BalanceCard({
  member,
  netBalance,
  currency,
  transactions = [],
}: {
  member: TripMember;
  netBalance: number;
  currency: string;
  transactions?: Transaction[];
}) {
  const isPositive = netBalance > 0.01;
  const isNegative = netBalance < -0.01;
  const animatedAbs = useCountUp(Math.abs(netBalance), 480);

  const outgoing = transactions.filter((t) => t.fromId === member.id);
  const incoming = transactions.filter((t) => t.toId === member.id);

  return (
    <div className="flex flex-col justify-between gap-2.5 rounded-xl border border-border bg-white p-4 transition-all hover:shadow-md">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            style={{ backgroundColor: getMemberColor(member.id) }}
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
          >
            {getInitials(member.display_name)}
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-sm font-bold text-ink">
                {member.display_name}
              </span>
              <span
                className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-600"
                title={`Member since ${formatShortDate(member.joined_at)}`}
              >
                Joined {formatShortDate(member.joined_at)}
              </span>
              {member.left_at && (
                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-xs font-medium text-amber-800">
                  Left
                </span>
              )}
            </div>
            <p className="text-xs font-medium text-muted">
              {isPositive
                ? "Gets back"
                : isNegative
                  ? "Needs to pay"
                  : "All settled"}
            </p>
          </div>
        </div>

        <div className="text-right">
          <div
            className={`inline-flex items-center gap-1 text-xl font-black tabular-nums ${
              isPositive
                ? "text-positive"
                : isNegative
                  ? "text-negative"
                  : "text-muted"
            }`}
          >
            {isPositive && <ArrowUpRight className="h-4 w-4" />}
            {isNegative && <ArrowDownRight className="h-4 w-4" />}
            {!isPositive && !isNegative && <Check className="h-4 w-4" />}
            <span>{formatMoney(animatedAbs, currency)}</span>
          </div>
        </div>
      </div>

      {(outgoing.length > 0 || incoming.length > 0) && (
        <div className="flex flex-wrap gap-1.5 border-t border-border pt-2 text-xs">
          {outgoing.map((t) => (
            <span
              key={`${t.fromId}-${t.toId}`}
              className="rounded-md bg-red-50 px-2 py-0.5 font-medium text-red-700"
            >
              Pay {t.toName} {formatMoney(t.amount, currency)}
            </span>
          ))}
          {incoming.map((t) => (
            <span
              key={`${t.fromId}-${t.toId}`}
              className="rounded-md bg-green-50 px-2 py-0.5 font-medium text-green-700"
            >
              From {t.fromName} {formatMoney(t.amount, currency)}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
