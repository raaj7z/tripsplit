import { ArrowUpRight, ArrowDownRight, Check } from "lucide-react";
import type { TripMember } from "@/types";
import { formatMoney } from "@/lib/currency";
import { getInitials, getMemberColor } from "@/lib/utils";

export function BalanceCard({
  member,
  netBalance,
  currency,
}: {
  member: TripMember;
  netBalance: number;
  currency: string;
}) {
  const isPositive = netBalance > 0.01;
  const isNegative = netBalance < -0.01;

  return (
    <div className="flex items-center justify-between rounded-xl border border-border bg-white p-4 transition-all hover:shadow-md">
      <div className="flex items-center gap-3">
        <div
          style={{ backgroundColor: getMemberColor(member.id) }}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
        >
          {getInitials(member.display_name)}
        </div>
        <div>
          <div className="flex items-center gap-1.5">
            <span className="text-sm font-bold text-ink">
              {member.display_name}
            </span>
            {member.left_at && (
              <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-medium text-slate-600">
                Left
              </span>
            )}
          </div>
          <p className="text-xs text-muted">
            {isPositive
              ? "Owed to them"
              : isNegative
                ? "Owes group"
                : "Settled up"}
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
          <span>{formatMoney(Math.abs(netBalance), currency)}</span>
        </div>
      </div>
    </div>
  );
}
