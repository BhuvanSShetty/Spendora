import type { Budget, Category, Transaction } from '../types';
import { daysInMonth, localToday, relativeMonth } from './dates';
import { sumMoney } from './money';

export function isCounted(transaction: Transaction): boolean {
  return (
    transaction.reviewStatus !== 'excluded' &&
    transaction.postingStatus === 'posted' &&
    !(
      ['income', 'refund'].includes(transaction.kind) && transaction.reviewStatus === 'needs_review'
    )
  );
}

export function expenseImpact(transaction: Transaction): number {
  if (!isCounted(transaction)) return 0;
  if (transaction.kind === 'expense') return transaction.amountMinor;
  if (transaction.kind === 'refund') return -transaction.amountMinor;
  return 0;
}

export function monthTransactions(transactions: Transaction[], month: string): Transaction[] {
  return transactions.filter((transaction) => transaction.date.startsWith(`${month}-`));
}

/** Net spending for one calendar date, using the same rules as monthly totals. */
export function dayTotals(transactions: Transaction[], date: string) {
  return totals(transactions.filter((transaction) => transaction.date === date));
}

export type ChartRange = 'week' | 'month' | 'all';
// Weekly means the current Monday–Sunday in the workspace timezone.
export function chartRangeTransactions(
  transactions: Transaction[],
  range: ChartRange,
  month: string,
  today = localToday(),
): Transaction[] {
  if (range === 'all') return transactions;
  if (range === 'month') return monthTransactions(transactions, month);
  const day = new Date(`${today}T12:00:00Z`);
  const offset = (day.getUTCDay() + 6) % 7;
  day.setUTCDate(day.getUTCDate() - offset);
  const start = day.toISOString().slice(0, 10);
  day.setUTCDate(day.getUTCDate() + 6);
  const end = day.toISOString().slice(0, 10);
  return transactions.filter((transaction) => transaction.date >= start && transaction.date <= end);
}

export function totals(transactions: Transaction[]) {
  const expenses = sumMoney(
    transactions.filter((t) => isCounted(t) && t.kind === 'expense'),
    (t) => t.amountMinor,
  );
  const refunds = sumMoney(
    transactions.filter((t) => isCounted(t) && t.kind === 'refund'),
    (t) => t.amountMinor,
  );
  const count = transactions.filter((t) => isCounted(t) && t.kind === 'expense').length;
  return { expenses, refunds, net: expenses - refunds, count };
}

export function breakdown(transactions: Transaction[], categories: Category[]) {
  const map = new Map<
    string,
    { id: string; name: string; color: string; amountMinor: bigint; count: number }
  >();
  for (const transaction of transactions) {
    if (!isCounted(transaction) || !['expense', 'refund'].includes(transaction.kind)) continue;
    const category = categories.find((item) => item.id === transaction.categoryId);
    const id = category?.id ?? 'uncategorised';
    const current = map.get(id) ?? {
      id,
      name: category?.name ?? 'Uncategorised',
      color: category?.color ?? '#a6a6a6',
      amountMinor: 0n,
      count: 0,
    };
    current.amountMinor += BigInt(expenseImpact(transaction));
    if (transaction.kind === 'expense') current.count += 1;
    map.set(id, current);
  }
  return [...map.values()].sort((a, b) =>
    a.amountMinor === b.amountMinor
      ? a.name.localeCompare(b.name)
      : a.amountMinor > b.amountMinor
        ? -1
        : 1,
  );
}

/** Pie slices cannot represent negative values; keep those credits visible separately. */
export function categorySpending(transactions: Transaction[], categories: Category[]) {
  const groups = breakdown(transactions, categories);
  const positive = groups.filter((group) => group.amountMinor > 0n);
  const credits = groups.filter((group) => group.amountMinor < 0n);
  return {
    groups,
    positive,
    credits,
    net: totals(transactions).net,
    positiveTotal: positive.reduce((sum, group) => sum + group.amountMinor, 0n),
  };
}

export function trend(
  transactions: Transaction[],
  month: string,
  granularity: 'daily' | 'weekly' | 'monthly',
) {
  if (granularity === 'monthly')
    return Array.from({ length: 6 }, (_, index) => {
      const key = relativeMonth(month, index - 5);
      return {
        label: new Date(`${key}-01T12:00:00Z`).toLocaleDateString('en-IN', {
          month: 'short',
          timeZone: 'UTC',
        }),
        current: Number(totals(monthTransactions(transactions, key)).net) / 100,
      };
    });
  const previous = relativeMonth(month, -1);
  const currentDays = daysInMonth(month);
  const previousDays = daysInMonth(previous);
  const days = Math.max(currentDays, previousDays);
  const buckets = Array.from(
    { length: granularity === 'daily' ? days : Math.ceil(days / 7) },
    (_, i) => ({
      label: granularity === 'daily' ? String(i + 1).padStart(2, '0') : `Week ${i + 1}`,
      currentMinor: 0n,
      previousMinor: 0n,
    }),
  );
  for (const transaction of transactions) {
    if (!transaction.date.startsWith(month) && !transaction.date.startsWith(previous)) continue;
    const day = Number(transaction.date.slice(-2));
    const index = granularity === 'daily' ? day - 1 : Math.floor((day - 1) / 7);
    if (!buckets[index]) continue;
    if (transaction.date.startsWith(month))
      buckets[index].currentMinor += BigInt(expenseImpact(transaction));
    else buckets[index].previousMinor += BigInt(expenseImpact(transaction));
  }
  return buckets.map((bucket, index) => ({
    label: bucket.label,
    current:
      granularity === 'daily' && index >= currentDays ? null : Number(bucket.currentMinor) / 100,
    previous:
      granularity === 'daily' && index >= previousDays ? null : Number(bucket.previousMinor) / 100,
  }));
}

export function allTimeTrend(transactions: Transaction[]) {
  const monthTotals = new Map<string, bigint>();
  for (const transaction of transactions) {
    const month = transaction.date.slice(0, 7);
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) continue;
    monthTotals.set(month, (monthTotals.get(month) ?? 0n) + BigInt(expenseImpact(transaction)));
  }
  const months = [...monthTotals.keys()].sort();
  const firstMonth = months[0];
  const lastMonth = months.at(-1);
  if (!firstMonth || !lastMonth) return [];
  const points: { label: string; current: number }[] = [];
  for (let month = firstMonth; month <= lastMonth; month = relativeMonth(month, 1)) {
    points.push({
      label: new Date(`${month}-01T12:00:00Z`).toLocaleDateString('en-IN', {
        month: 'short',
        year: 'numeric',
        timeZone: 'UTC',
      }),
      current: Number(monthTotals.get(month) ?? 0n) / 100,
    });
  }
  return points;
}

export function budgetRows(
  transactions: Transaction[],
  categories: Category[],
  budgets: Budget[],
  month: string,
) {
  const amounts = breakdown(monthTransactions(transactions, month), categories);
  return categories
    .filter((c) => c.kind === 'expense')
    .map((category) => {
      const budget = budgets.find((b) => b.month === month && b.categoryId === category.id);
      const actualMinor = amounts.find((item) => item.id === category.id)?.amountMinor ?? 0n;
      const limitMinor = BigInt(budget?.limitMinor ?? 0);
      const ratio =
        limitMinor > 0n
          ? Number((actualMinor * 10000n) / limitMinor) / 100
          : actualMinor > 0n
            ? 100
            : 0;
      return {
        category,
        actualMinor,
        limitMinor,
        remainingMinor: limitMinor - actualMinor,
        ratio,
        version: budget?.version ?? 0,
        hasBudget: Boolean(budget),
        status: !budget
          ? 'No budget'
          : actualMinor > limitMinor
            ? 'Over budget'
            : ratio >= 85
              ? 'Almost there'
              : 'On track',
      };
    });
}
