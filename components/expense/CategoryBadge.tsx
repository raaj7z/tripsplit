import { EXPENSE_CATEGORIES } from "@/lib/utils";
import type { ExpenseCategory } from "@/types";

export function CategoryBadge({ category }: { category: ExpenseCategory }) {
  const info = EXPENSE_CATEGORIES[category] ?? EXPENSE_CATEGORIES.other;
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${info.badgeClass}`}
    >
      <span>{info.emoji}</span>
      <span>{info.label}</span>
    </span>
  );
}
