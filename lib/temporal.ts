export function isMemberEligibleForExpense(
  member: { joined_at: string; left_at: string | null },
  expenseDate: Date,
  overrideEligible = false
): boolean {
  if (overrideEligible) return true;
  const joinedAt = new Date(member.joined_at);
  if (new Date(expenseDate.toDateString()) < new Date(joinedAt.toDateString())) return false;
  if (member.left_at) {
    const leftAt = new Date(member.left_at);
    if (new Date(expenseDate.toDateString()) > new Date(leftAt.toDateString())) return false;
  }
  return true;
}

export function eligibleMemberIds(
  members: { id: string; joined_at: string; left_at: string | null }[],
  expenseDate: Date,
  overrides: Record<string, boolean> = {}
): string[] {
  return members
    .filter((m) => isMemberEligibleForExpense(m, expenseDate, overrides[m.id]))
    .map((m) => m.id);
}
