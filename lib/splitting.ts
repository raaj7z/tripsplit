export function computeEqualSplits(
  total: number,
  memberIds: string[]
): Record<string, number> {
  const n = memberIds.length;
  if (n === 0) return {};
  const totalCents = Math.round(total * 100);
  const baseCents = Math.floor(totalCents / n);
  const remainder = totalCents - baseCents * n;
  return Object.fromEntries(
    memberIds.map((id, i) => [id, (i < remainder ? baseCents + 1 : baseCents) / 100])
  );
}

export function validateExactSplits(
  total: number,
  splits: Record<string, number>
): { valid: boolean; diff: number } {
  const sum = Object.values(splits).reduce((a, b) => a + b, 0);
  const diff = Math.round((total - sum) * 100) / 100;
  return { valid: Math.abs(diff) < 0.01, diff };
}
