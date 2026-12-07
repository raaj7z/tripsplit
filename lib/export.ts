import type { Expense, ExpenseSplit, TripMember } from "@/types";

const FORMULA_PREFIX = /^[=+\-@\t\r]/;

export function escapeCsv(val: unknown): string {
  let s = String(val ?? "");
  // Prevent CSV / spreadsheet formula injection
  if (FORMULA_PREFIX.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export function buildExpensesCsv(
  expenses: Expense[],
  splits: ExpenseSplit[],
  members: TripMember[],
  baseCurrency: string
): string {
  const memberName = Object.fromEntries(members.map((m) => [m.id, m.display_name]));
  const header = [
    "Date",
    "Title",
    "Category",
    "Amount",
    "Currency",
    `Amount (${baseCurrency})`,
    "Paid By",
    "Split Type",
    "Fixed Cost",
    "Splits",
    "Notes",
  ];

  const rows = expenses.map((e) => {
    const expSplits = splits
      .filter((s) => s.expense_id === e.id)
      .map((s) => `${memberName[s.member_id] ?? "Unknown"}:${Number(s.amount).toFixed(2)}`)
      .join("; ");
    return [
      e.expense_date,
      e.title,
      e.category,
      Number(e.amount).toFixed(2),
      e.currency,
      Number(e.amount_in_base).toFixed(2),
      memberName[e.paid_by] ?? "Unknown",
      e.split_type,
      e.is_fixed_cost ? "Yes" : "No",
      expSplits,
      e.notes ?? "",
    ]
      .map(escapeCsv)
      .join(",");
  });

  return [header.map(escapeCsv).join(","), ...rows].join("\n");
}

export function downloadCsv(filename: string, csvContent: string): void {
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
