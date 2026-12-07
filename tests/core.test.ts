import test from "node:test";
import assert from "node:assert/strict";
import { eligibleMemberIds, isMemberEligibleForExpense } from "../lib/temporal.ts";
import { computeEqualSplits, validateExactSplits } from "../lib/splitting.ts";
import { computeNetBalances, minimizeTransactions } from "../lib/settlement.ts";

test("Edge Case 1: Person joins mid-trip is excluded from earlier expenses unless overridden", () => {
  const members = [
    { id: "aman", joined_at: "2026-12-01T09:00:00Z", left_at: null },
    { id: "neha", joined_at: "2026-12-04T10:00:00Z", left_at: null },
  ];
  const day2 = new Date("2026-12-02T12:00:00Z");
  const day4 = new Date("2026-12-04T12:00:00Z");

  assert.deepEqual(eligibleMemberIds(members, day2), ["aman"]);
  assert.deepEqual(eligibleMemberIds(members, day4), ["aman", "neha"]);
  assert.equal(isMemberEligibleForExpense(members[1], day2, true), true);
});

test("Edge Case 2: Person leaves early is excluded after left_at", () => {
  const karan = { id: "karan", joined_at: "2026-12-01T09:00:00Z", left_at: "2026-12-03T18:00:00Z" };
  assert.equal(isMemberEligibleForExpense(karan, new Date("2026-12-03T12:00:00Z")), true);
  assert.equal(isMemberEligibleForExpense(karan, new Date("2026-12-04T12:00:00Z")), false);
});

test("Edge Case 3 & 4: Subset split & same person pays and is in split (no double count)", () => {
  const expenses = [{ amount_in_base: 900, paid_by: "aman" }];
  const splits = [
    { member_id: "aman", amount: 300 },
    { member_id: "riya", amount: 300 },
    { member_id: "karan", amount: 300 },
  ];
  const balances = computeNetBalances(expenses, splits);
  assert.deepEqual(balances, { aman: 600, riya: -300, karan: -300 });
});

test("Edge Case 5: Rounding-safe equal split distributes remainder cents cleanly", () => {
  const splits = computeEqualSplits(100, ["a", "b", "c"]);
  assert.deepEqual(splits, { a: 33.34, b: 33.33, c: 33.33 });
  const total = Object.values(splits).reduce((s, v) => s + v, 0);
  assert.equal(Math.round(total * 100) / 100, 100);
});

test("Exact split validation catches mismatches", () => {
  assert.equal(validateExactSplits(500, { a: 200, b: 300 }).valid, true);
  const bad = validateExactSplits(500, { a: 200, b: 250 });
  assert.equal(bad.valid, false);
  assert.equal(bad.diff, 50);
});

test("Edge Case 6: Circular debts (A->B->C->A) collapse to minimum transactions", () => {
  // Aman paid 300 for Riya; Riya paid 300 for Karan; Karan paid 300 for Aman
  const expenses = [
    { amount_in_base: 300, paid_by: "aman" },
    { amount_in_base: 300, paid_by: "riya" },
    { amount_in_base: 300, paid_by: "karan" },
  ];
  const splits = [
    { member_id: "riya", amount: 300 },
    { member_id: "karan", amount: 300 },
    { member_id: "aman", amount: 300 },
  ];
  const balances = computeNetBalances(expenses, splits);
  const txns = minimizeTransactions(balances, [
    { id: "aman", display_name: "Aman" },
    { id: "riya", display_name: "Riya" },
    { id: "karan", display_name: "Karan" },
  ]);
  assert.equal(txns.length, 0);
});

test("Greedy settlement minimizes multi-person uneven balances", () => {
  const balances = { aman: 1200, riya: -700, karan: -500 };
  const txns = minimizeTransactions(balances, [
    { id: "aman", display_name: "Aman" },
    { id: "riya", display_name: "Riya" },
    { id: "karan", display_name: "Karan" },
  ]);
  assert.equal(txns.length, 2);
  assert.deepEqual(txns[0], {
    fromId: "riya",
    fromName: "Riya",
    toId: "aman",
    toName: "Aman",
    amount: 700,
  });
  assert.deepEqual(txns[1], {
    fromId: "karan",
    fromName: "Karan",
    toId: "aman",
    toName: "Aman",
    amount: 500,
  });
});
