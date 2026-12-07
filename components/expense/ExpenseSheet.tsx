"use client";

import { useEffect, useMemo, useState } from "react";
import * as Checkbox from "@radix-ui/react-checkbox";
import { Check, Upload, Lock } from "lucide-react";
import type {
  Expense,
  ExpenseCategory,
  ExpenseSplit,
  SplitType,
  TripMember,
} from "@/types";
import { validateReceiptFile } from "@/lib/trip-service";
import {
  SUPPORTED_CURRENCIES,
  convertToBase,
  formatMoney,
} from "@/lib/currency";
import { computeEqualSplits, validateExactSplits } from "@/lib/splitting";
import { isMemberEligibleForExpense } from "@/lib/temporal";
import { EXPENSE_CATEGORIES, formatShortDate } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/primitives";
import { Sheet, SheetContent } from "@/components/ui/sheet";
import { useToast } from "@/components/providers";

export function ExpenseSheet({
  open,
  onOpenChange,
  members,
  baseCurrency,
  defaultDate,
  editingExpense = null,
  editingSplits = [],
  onSubmitExpense,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  members: TripMember[];
  baseCurrency: string;
  defaultDate?: string;
  editingExpense?: Expense | null;
  editingSplits?: ExpenseSplit[];
  onSubmitExpense: (payload: {
    title: string;
    amount: number;
    currency: string;
    amount_in_base: number;
    category: ExpenseCategory;
    expense_date: string;
    paid_by: string;
    split_type: SplitType;
    is_fixed_cost: boolean;
    notes: string | null;
    existingReceiptUrl?: string | null;
    splits: { member_id: string; amount: number; override_eligible: boolean }[];
    receiptFile?: File | null;
  }) => Promise<void>;
}) {
  const { toast } = useToast();
  const today = defaultDate || new Date().toISOString().slice(0, 10);

  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [currency, setCurrency] = useState(baseCurrency);
  const [category, setCategory] = useState<ExpenseCategory>("food");
  const [expenseDate, setExpenseDate] = useState(today);
  const [paidBy, setPaidBy] = useState(members[0]?.id ?? "");
  const [splitType, setSplitType] = useState<SplitType>("equal");
  const [isFixedCost, setIsFixedCost] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [overrides, setOverrides] = useState<Record<string, boolean>>({});
  const [exactAmounts, setExactAmounts] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptPreview, setReceiptPreview] = useState<string | null>(null);
  const [fxPreview, setFxPreview] = useState<{
    amountInBase: number;
    rate: number;
    fallback: boolean;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Recompute eligible members whenever expenseDate or overrides change
  const eligibilityMap = useMemo(() => {
    const expDateObj = new Date(`${expenseDate}T12:00:00Z`);
    return Object.fromEntries(
      members.map((m) => [
        m.id,
        {
          natural: isMemberEligibleForExpense(m, expDateObj, false),
          effective: isMemberEligibleForExpense(m, expDateObj, Boolean(overrides[m.id])),
        },
      ])
    );
  }, [members, expenseDate, overrides]);

  // Reset or populate form when opened
  useEffect(() => {
    if (!open) return;
    if (editingExpense) {
      setTitle(editingExpense.title);
      setAmount(String(editingExpense.amount));
      setCurrency(editingExpense.currency);
      setCategory(editingExpense.category);
      setExpenseDate(editingExpense.expense_date);
      setPaidBy(editingExpense.paid_by);
      setSplitType(editingExpense.split_type);
      setIsFixedCost(editingExpense.is_fixed_cost);
      const ov: Record<string, boolean> = {};
      const ex: Record<string, string> = {};
      editingSplits.forEach((s) => {
        if (s.override_eligible) ov[s.member_id] = true;
        ex[s.member_id] = String(s.amount);
      });
      setOverrides(ov);
      setExactAmounts(ex);
      setSelectedIds(editingSplits.map((s) => s.member_id));
      setNotes(editingExpense.notes ?? "");
      setReceiptFile(null);
      setReceiptPreview(editingExpense.receipt_url);
      return;
    }
    setTitle("");
    setAmount("");
    setCurrency(baseCurrency);
    setCategory("food");
    setExpenseDate(today);
    setPaidBy(members[0]?.id ?? "");
    setSplitType("equal");
    setIsFixedCost(false);
    setOverrides({});
    setExactAmounts({});
    setNotes("");
    setReceiptFile(null);
    setReceiptPreview(null);
  }, [open, baseCurrency, today, members, editingExpense, editingSplits]);

  // Auto-select eligible members when date/overrides change (only in create mode)
  useEffect(() => {
    if (editingExpense) return;
    const eligible = members
      .filter((m) => eligibilityMap[m.id]?.effective)
      .map((m) => m.id);
    setSelectedIds(eligible);
  }, [members, eligibilityMap, editingExpense]);

  // Live currency conversion preview via Frankfurter
  useEffect(() => {
    const num = Number(amount);
    if (!num || num <= 0) {
      setFxPreview(null);
      return;
    }
    let active = true;
    convertToBase(num, currency, baseCurrency).then((res) => {
      if (active) setFxPreview(res);
    });
    return () => {
      active = false;
    };
  }, [amount, currency, baseCurrency]);

  const numericAmount = Number(amount) || 0;
  const effectiveBaseAmount = fxPreview?.amountInBase ?? numericAmount;

  const equalSplitMap = useMemo(
    () => computeEqualSplits(effectiveBaseAmount, selectedIds),
    [effectiveBaseAmount, selectedIds]
  );

  const exactNumericMap = useMemo(() => {
    const out: Record<string, number> = {};
    selectedIds.forEach((id) => {
      out[id] = Number(exactAmounts[id] || 0);
    });
    return out;
  }, [selectedIds, exactAmounts]);

  const exactValidation = useMemo(
    () => validateExactSplits(effectiveBaseAmount, exactNumericMap),
    [effectiveBaseAmount, exactNumericMap]
  );

  function toggleMember(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function toggleOverride(id: string) {
    setOverrides((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!title.trim() || numericAmount <= 0) {
      toast("Enter a valid title and amount", "error");
      return;
    }
    if (!paidBy) {
      toast("Select who paid for this expense", "error");
      return;
    }
    if (selectedIds.length === 0) {
      toast("Select at least one member in the split", "error");
      return;
    }

    let splitRows: { member_id: string; amount: number; override_eligible: boolean }[] = [];

    if (splitType === "equal") {
      splitRows = selectedIds.map((id) => ({
        member_id: id,
        amount: equalSplitMap[id] ?? 0,
        override_eligible: Boolean(overrides[id]),
      }));
    } else {
      if (!exactValidation.valid) {
        toast(
          `Exact splits differ by ${formatMoney(exactValidation.diff, baseCurrency)}`,
          "error"
        );
        return;
      }
      splitRows = selectedIds.map((id) => ({
        member_id: id,
        amount: Math.round((exactNumericMap[id] ?? 0) * 100) / 100,
        override_eligible: Boolean(overrides[id]),
      }));
    }

    setSubmitting(true);
    try {
      const fx = await convertToBase(numericAmount, currency, baseCurrency);
      await onSubmitExpense({
        title: title.trim(),
        amount: numericAmount,
        currency,
        amount_in_base: fx.amountInBase,
        category,
        expense_date: expenseDate,
        paid_by: paidBy,
        split_type: splitType,
        is_fixed_cost: isFixedCost,
        notes: notes.trim() || null,
        existingReceiptUrl: editingExpense?.receipt_url ?? null,
        splits: splitRows,
        receiptFile,
      });
      if (typeof navigator !== "undefined" && navigator.vibrate) {
        navigator.vibrate([10, 50, 10]);
      }
      onOpenChange(false);
    } catch (err) {
      toast(err instanceof Error ? err.message : "Failed to add expense", "error");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title={editingExpense ? "Edit Expense" : "Add Expense"}
        description="Temporal eligibility automatically excludes late joiners and early leavers unless overridden."
      >
        <form onSubmit={handleSubmit} className="space-y-4 pb-4">
          {/* 1. Title */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">
              Title
            </label>
            <Input
              required
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Dinner, Hotel, Train tickets..."
            />
          </div>

          {/* 2. Amount + Currency */}
          <div className="grid grid-cols-3 gap-2">
            <div className="col-span-2">
              <label className="mb-1 block text-xs font-semibold text-ink">
                Amount
              </label>
              <Input
                type="number"
                required
                min="0.01"
                step="0.01"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="1200"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Currency
              </label>
              <select
                value={currency}
                onChange={(e) => setCurrency(e.target.value)}
                className="flex h-10 w-full rounded-lg border border-border bg-white px-2.5 text-sm font-semibold text-ink focus:border-brand focus:outline-none"
              >
                {SUPPORTED_CURRENCIES.map((c) => (
                  <option key={c.code} value={c.code}>
                    {c.code} ({c.symbol})
                  </option>
                ))}
              </select>
            </div>
          </div>
          {currency !== baseCurrency && fxPreview && (
            <p className="rounded-lg bg-sky-50 px-3 py-1.5 text-xs font-medium text-sky-800">
              {fxPreview.fallback
                ? `FX offline fallback: treating as ${formatMoney(fxPreview.amountInBase, baseCurrency)}`
                : `Live Frankfurter rate (1 ${currency} ≈ ${fxPreview.rate.toFixed(2)} ${baseCurrency}): ${formatMoney(fxPreview.amountInBase, baseCurrency)}`}
            </p>
          )}

          {/* 3. Category chips */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Category
            </label>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {Object.entries(EXPENSE_CATEGORIES).map(([key, info]) => (
                <button
                  type="button"
                  key={key}
                  onClick={() => setCategory(key as ExpenseCategory)}
                  className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    category === key
                      ? "border-brand bg-sky-50 text-brand"
                      : "border-border bg-white text-ink hover:bg-slate-50"
                  }`}
                >
                  <span>{info.emoji}</span>
                  <span>{info.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* 4. Date + Fixed cost */}
          <div className="grid grid-cols-2 items-end gap-3">
            <div>
              <label className="mb-1 block text-xs font-semibold text-ink">
                Expense Date
              </label>
              <Input
                type="date"
                required
                value={expenseDate}
                onChange={(e) => setExpenseDate(e.target.value)}
              />
            </div>
            <label className="flex h-10 cursor-pointer items-center gap-2 rounded-lg border border-border bg-surface px-3 text-xs font-semibold text-ink">
              <input
                type="checkbox"
                checked={isFixedCost}
                onChange={(e) => setIsFixedCost(e.target.checked)}
                className="h-4 w-4 accent-brand"
              />
              Fixed upfront cost
            </label>
          </div>

          {/* 5. Paid by */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-ink">
              Paid By
            </label>
            <div className="flex flex-wrap gap-2">
              {members.map((m) => (
                <button
                  type="button"
                  key={m.id}
                  onClick={() => setPaidBy(m.id)}
                  className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
                    paidBy === m.id
                      ? "border-brand bg-brand text-white"
                      : "border-border bg-white text-ink hover:bg-slate-50"
                  }`}
                >
                  {m.display_name}
                </button>
              ))}
            </div>
          </div>

          {/* 6 & 7. Split Type & Split Among */}
          <div className="rounded-xl border border-border bg-surface p-3.5">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-muted">
                Split Among ({selectedIds.length})
              </span>
              <div className="inline-flex rounded-lg border border-border bg-white p-0.5 text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setSplitType("equal")}
                  className={`rounded-md px-2.5 py-1 ${
                    splitType === "equal"
                      ? "bg-brand text-white"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Equal
                </button>
                <button
                  type="button"
                  onClick={() => setSplitType("exact")}
                  className={`rounded-md px-2.5 py-1 ${
                    splitType === "exact"
                      ? "bg-brand text-white"
                      : "text-muted hover:text-ink"
                  }`}
                >
                  Exact
                </button>
              </div>
            </div>

            <div className="space-y-2">
              {members.map((m) => {
                const status = eligibilityMap[m.id];
                const isChecked = selectedIds.includes(m.id);
                const disabled = !status?.effective;

                return (
                  <div
                    key={m.id}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs ${
                      disabled
                        ? "border-dashed border-slate-200 bg-slate-100/70 opacity-75"
                        : "border-border bg-white"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Checkbox.Root
                        checked={isChecked}
                        disabled={disabled}
                        onCheckedChange={() => toggleMember(m.id)}
                        className="flex h-4 w-4 items-center justify-center rounded border border-slate-300 bg-white data-[state=checked]:border-brand data-[state=checked]:bg-brand disabled:opacity-40"
                      >
                        <Checkbox.Indicator>
                          <Check className="h-3 w-3 text-white" />
                        </Checkbox.Indicator>
                      </Checkbox.Root>
                      <div>
                        <span className="font-semibold text-ink">
                          {m.display_name}
                        </span>
                        <span className="ml-2 text-xs text-muted">
                          Joined {formatShortDate(m.joined_at)}
                        </span>
                        {!status?.natural && (
                          <span
                            className="ml-2 inline-flex items-center gap-1 text-xs font-medium text-amber-700"
                            title={`Excluded: Joined ${formatShortDate(m.joined_at)}${m.left_at ? ` · Left ${formatShortDate(m.left_at)}` : ""}`}
                          >
                            <Lock className="h-3 w-3" />
                            Joined after date
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      {!status?.natural && (
                        <button
                          type="button"
                          role="switch"
                          aria-checked={Boolean(overrides[m.id])}
                          onClick={() => toggleOverride(m.id)}
                          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold transition ${
                            overrides[m.id]
                              ? "border-brand bg-sky-50 text-brand"
                              : "border-amber-300 bg-amber-50 text-amber-800"
                          }`}
                        >
                          <span
                            className={`h-3 w-6 rounded-full p-0.5 transition ${
                              overrides[m.id] ? "bg-brand" : "bg-amber-300"
                            }`}
                          >
                            <span
                              className={`block h-2 w-2 rounded-full bg-white transition ${
                                overrides[m.id] ? "translate-x-3" : "translate-x-0"
                              }`}
                            />
                          </span>
                          <span>
                            {overrides[m.id]
                              ? `Included (${m.display_name})`
                              : `Include late joiner (${m.display_name})?`}
                          </span>
                        </button>
                      )}

                      {splitType === "equal" ? (
                        <span className="font-mono font-semibold text-ink">
                          {isChecked
                            ? formatMoney(equalSplitMap[m.id] ?? 0, baseCurrency)
                            : "—"}
                        </span>
                      ) : (
                        isChecked && (
                          <Input
                            type="number"
                            min="0"
                            step="0.01"
                            value={exactAmounts[m.id] ?? ""}
                            onChange={(e) =>
                              setExactAmounts((prev) => ({
                                ...prev,
                                [m.id]: e.target.value,
                              }))
                            }
                            placeholder="0.00"
                            className="h-8 w-24 text-right text-xs"
                          />
                        )
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {splitType === "exact" && (
              <p
                className={`mt-2 text-right text-xs font-semibold ${
                  exactValidation.valid ? "text-positive" : "text-negative"
                }`}
              >
                {exactValidation.valid
                  ? "Exact splits match total"
                  : `Remaining to allocate: ${formatMoney(exactValidation.diff, baseCurrency)}`}
              </p>
            )}
          </div>

          {/* 9. Receipt photo */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">
              Receipt Photo (Optional)
            </label>
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-lg border border-dashed border-border bg-surface px-3 py-2.5 text-xs font-medium text-muted hover:border-brand hover:text-brand">
              <Upload className="h-4 w-4" />
              <span>{receiptFile ? receiptFile.name : "Upload receipt image"}</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  if (file) {
                    const err = validateReceiptFile(file);
                    if (err) {
                      toast(err, "error");
                      e.target.value = "";
                      return;
                    }
                    setReceiptFile(file);
                    setReceiptPreview(URL.createObjectURL(file));
                  } else {
                    setReceiptFile(null);
                    setReceiptPreview(editingExpense?.receipt_url ?? null);
                  }
                }}
              />
            </label>
            {receiptPreview && (
              <img
                src={receiptPreview}
                alt="Receipt preview"
                className="mt-2 h-24 w-24 rounded-lg border border-border object-cover"
              />
            )}
          </div>

          {/* 10. Notes */}
          <div>
            <label className="mb-1 block text-xs font-semibold text-ink">
              Notes (Optional)
            </label>
            <Textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Extra details..."
              className="min-h-[60px]"
            />
          </div>

          <Button type="submit" disabled={submitting} className="w-full" size="lg">
            {submitting
              ? "Saving Expense..."
              : editingExpense
                ? "Update Expense"
                : "Save Expense"}
          </Button>
        </form>
      </SheetContent>
    </Sheet>
  );
}
