export type Transaction = {
  fromId: string;
  fromName: string;
  toId: string;
  toName: string;
  amount: number;
};

export function computeNetBalances(
  expenses: { amount_in_base: number; paid_by: string }[],
  splits: { member_id: string; amount: number }[]
): Record<string, number> {
  const b: Record<string, number> = {};
  for (const e of expenses) b[e.paid_by] = (b[e.paid_by] ?? 0) + Number(e.amount_in_base);
  for (const s of splits) b[s.member_id] = (b[s.member_id] ?? 0) - Number(s.amount);
  return Object.fromEntries(Object.entries(b).map(([k, v]) => [k, Math.round(v * 100) / 100]));
}

export function minimizeTransactions(
  balances: Record<string, number>,
  members: { id: string; display_name: string }[]
): Transaction[] {
  const nameMap = Object.fromEntries(members.map((m) => [m.id, m.display_name]));
  const eps = 0.005;
  const creditors = Object.entries(balances)
    .filter(([, v]) => v > eps)
    .map(([id, amt]) => ({ id, amt }))
    .sort((a, b) => b.amt - a.amt);
  const debtors = Object.entries(balances)
    .filter(([, v]) => v < -eps)
    .map(([id, amt]) => ({ id, amt: -amt }))
    .sort((a, b) => b.amt - a.amt);
  const txns: Transaction[] = [];
  let i = 0;
  let j = 0;
  while (i < creditors.length && j < debtors.length) {
    const amount = Math.min(creditors[i].amt, debtors[j].amt);
    if (amount > eps) {
      txns.push({
        fromId: debtors[j].id,
        fromName: nameMap[debtors[j].id] ?? "Unknown",
        toId: creditors[i].id,
        toName: nameMap[creditors[i].id] ?? "Unknown",
        amount: Math.round(amount * 100) / 100,
      });
    }
    creditors[i].amt -= amount;
    debtors[j].amt -= amount;
    if (creditors[i].amt < eps) i++;
    if (debtors[j].amt < eps) j++;
  }
  return txns;
}
