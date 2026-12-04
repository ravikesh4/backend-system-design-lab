// Expense sharing (Splitwise): split strategies, balances in integer cents, and debt simplification.

export interface Split {
  userId: string;
  amount: number; // cents this user owes for the expense
}

/** Strategy: how an expense is divided. Amounts are integer cents so totals always add up. */
export interface SplitStrategy {
  split(total: number, users: string[]): Split[];
}

export class EqualSplit implements SplitStrategy {
  split(total: number, users: string[]) {
    const base = Math.floor(total / users.length);
    let extra = total - base * users.length; // the leftover cents go to the first users
    return users.map((userId) => ({ userId, amount: base + (extra-- > 0 ? 1 : 0) }));
  }
}

export class ExactSplit implements SplitStrategy {
  constructor(private amounts: Record<string, number>) {}
  split(total: number, users: string[]) {
    const out = users.map((userId) => ({ userId, amount: this.amounts[userId] ?? 0 }));
    if (out.reduce((s, x) => s + x.amount, 0) !== total) throw new Error('exact amounts must add up to the total');
    return out;
  }
}

export class PercentSplit implements SplitStrategy {
  constructor(private percents: Record<string, number>) {}
  split(total: number, users: string[]) {
    if (users.reduce((s, u) => s + (this.percents[u] ?? 0), 0) !== 100) throw new Error('percentages must add up to 100');
    const out = users.map((userId) => ({ userId, amount: Math.floor((total * (this.percents[userId] ?? 0)) / 100) }));
    let left = total - out.reduce((s, x) => s + x.amount, 0);
    for (let i = 0; left > 0; i = (i + 1) % out.length, left--) out[i].amount++;
    return out;
  }
}

export interface Expense {
  id: string;
  groupId: string;
  paidBy: string;
  total: number;
  splits: Split[];
  note: string;
}

export class Ledger {
  private expenses: Expense[] = [];
  private seq = 0;

  add(groupId: string, paidBy: string, total: number, users: string[], strategy: SplitStrategy, note = ''): Expense {
    if (!Number.isInteger(total) || total <= 0) throw new Error('total must be a positive number of cents');
    const e: Expense = { id: `E${++this.seq}`, groupId, paidBy, total, splits: strategy.split(total, users), note };
    this.expenses.push(e);
    return e;
  }

  /** Net balance per user in a group: positive = is owed money, negative = owes money. Sums to 0. */
  balances(groupId: string): Map<string, number> {
    const net = new Map<string, number>();
    const add = (u: string, v: number) => net.set(u, (net.get(u) ?? 0) + v);
    for (const e of this.expenses) {
      if (e.groupId !== groupId) continue;
      add(e.paidBy, e.total);
      for (const s of e.splits) add(s.userId, -s.amount);
    }
    return net;
  }

  /**
   * Simplify debts: repeatedly match the person who owes most with the person owed most. This needs
   * at most n - 1 payments. (Finding the true minimum is NP-hard, so apps use a greedy like this.)
   */
  settleUp(groupId: string): { from: string; to: string; amount: number }[] {
    const owe = [...this.balances(groupId)].filter(([, v]) => v < 0).map(([u, v]) => ({ u, v: -v }));
    const owed = [...this.balances(groupId)].filter(([, v]) => v > 0).map(([u, v]) => ({ u, v }));
    const out: { from: string; to: string; amount: number }[] = [];
    while (owe.length && owed.length) {
      owe.sort((a, b) => b.v - a.v);
      owed.sort((a, b) => b.v - a.v);
      const amount = Math.min(owe[0].v, owed[0].v);
      out.push({ from: owe[0].u, to: owed[0].u, amount });
      owe[0].v -= amount;
      owed[0].v -= amount;
      if (owe[0].v === 0) owe.shift();
      if (owed[0].v === 0) owed.shift();
    }
    return out;
  }
}
