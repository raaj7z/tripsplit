"use client";

import {
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Tooltip as RechartsTooltip,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
} from "recharts";
import { formatMoney } from "@/lib/currency";
import { Card } from "@/components/ui/primitives";

export function SettlementCharts({
  categoryData,
  dayData,
  currency,
}: {
  categoryData: { name: string; value: number; color: string }[];
  dayData: { date: string; amount: number }[];
  currency: string;
}) {
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card>
        <h3 className="text-sm font-bold text-ink">Category-wise Spend</h3>
        <p className="text-xs text-muted">Breakdown across trip categories</p>
        {categoryData.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-muted">
            No expenses recorded
          </div>
        ) : (
          <div className="mt-3 flex flex-col items-center sm:flex-row">
            <div className="h-60 w-full sm:w-60">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={categoryData}
                    dataKey="value"
                    nameKey="name"
                    cx="50%"
                    cy="50%"
                    innerRadius={52}
                    outerRadius={84}
                    paddingAngle={3}
                  >
                    {categoryData.map((entry) => (
                      <Cell key={entry.name} fill={entry.color} />
                    ))}
                  </Pie>
                  <RechartsTooltip
                    formatter={(value) => formatMoney(Number(value), currency)}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="flex-1 space-y-2 text-xs">
              {categoryData.map((item) => (
                <div
                  key={item.name}
                  className="flex items-center justify-between gap-4"
                >
                  <span className="inline-flex items-center gap-2 font-medium text-ink">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    {item.name}
                  </span>
                  <span className="font-mono font-semibold text-ink">
                    {formatMoney(item.value, currency)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>

      <Card>
        <h3 className="text-sm font-bold text-ink">Day-wise Spending Trend</h3>
        <p className="text-xs text-muted">Total base spend per day</p>
        {dayData.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-xs text-muted">
            No daily spend data
          </div>
        ) : (
          <div className="mt-3 h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={dayData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E2E8F0" />
                <XAxis dataKey="date" tick={{ fontSize: 11, fill: "#64748B" }} />
                <YAxis tick={{ fontSize: 11, fill: "#64748B" }} />
                <RechartsTooltip
                  formatter={(value) => formatMoney(Number(value), currency)}
                />
                <Bar dataKey="amount" fill="#0EA5E9" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>
    </div>
  );
}
