import { describe, expect, it } from 'vitest';
import type { Category, Transaction } from '../types';
import {
  allTimeTrend,
  breakdown,
  budgetRows,
  categorySpending,
  dayTotals,
  isCounted,
  monthTransactions,
  totals,
  trend,
} from './analytics';
import { formatMoney, parseMoney, sumMoney } from './money';
import { dateInTimeZone, relativeMonth, validDate } from './dates';
import { buildTransactionsCSV } from './export';

const food: Category = { id: 'food', name: 'Food', kind: 'expense', color: '#7462e8' };
function expense(overrides: Partial<Transaction> = {}): Transaction {
  return {
    id: 'example',
    accountId: null,
    categoryId: 'food',
    amountMinor: 10000,
    currency: 'INR',
    kind: 'expense',
    date: '2026-11-30',
    merchant: 'Example café',
    remarks: '',
    reviewStatus: 'confirmed',
    postingStatus: 'posted',
    version: 1,
    ...overrides,
  };
}

describe('money at API and input boundaries', () => {
  it('keeps fractional rupees in integer paise', () => {
    expect(parseMoney('0.29')).toBe(29);
    expect(parseMoney('1.2')).toBe(120);
    expect(formatMoney(12345678n)).toBe('₹1,23,456.78');
    expect(formatMoney(-1n)).toBe('−₹0.01');
    for (const invalid of ['0', '-1', '1.001', 'NaN', '1e3', '10000000000.01']) {
      expect(() => parseMoney(invalid)).toThrow();
    }
  });

  it('sums beyond JavaScript’s safe integer range without losing paise', () => {
    const amounts = Array.from({ length: 10000 }, () => 1_000_000_000_000);
    expect(sumMoney(amounts, (value) => value)).toBe(10_000_000_000_000_000n);
  });
});

describe('spending and budgets', () => {
  it('subtracts refunds and ignores income, transfers, excluded, and unposted rows', () => {
    const transactions = [
      expense(),
      expense({ amountMinor: 1500, kind: 'refund' }),
      expense({ kind: 'income' }),
      expense({ kind: 'transfer' }),
      expense({ reviewStatus: 'excluded' }),
      expense({ postingStatus: 'pending' }),
      expense({ postingStatus: 'reversed' }),
      expense({ amountMinor: 2000, reviewStatus: 'needs_review', categoryId: null }),
    ];
    expect(totals(transactions)).toEqual({
      expenses: 12000n,
      refunds: 1500n,
      net: 10500n,
      count: 2,
    });
    const groups = breakdown(transactions, [food]);
    expect(groups.find((item) => item.id === 'food')?.amountMinor).toBe(8500n);
    expect(groups.find((item) => item.id === 'uncategorised')?.amountMinor).toBe(2000n);
    expect(groups.reduce((sum, item) => sum + item.amountMinor, 0n)).toBe(totals(transactions).net);
  });

  it('counts only the chosen day, using the normal spending and review rules', () => {
    const rows = [
      expense({ date: '2026-12-11', amountMinor: 200000 }),
      expense({ date: '2026-12-10', amountMinor: 900000 }),
      expense({ date: '2026-12-11', kind: 'refund', amountMinor: 150000 }),
      expense({
        date: '2026-12-11',
        kind: 'refund',
        amountMinor: 30000,
        reviewStatus: 'needs_review',
      }),
      expense({ date: '2026-12-11', kind: 'income', amountMinor: 300000 }),
      expense({ date: '2026-12-11', reviewStatus: 'excluded' }),
    ];
    expect(dayTotals(rows, '2026-12-11')).toEqual({
      expenses: 200000n,
      refunds: 150000n,
      net: 50000n,
      count: 1,
    });
    expect(dayTotals(rows, '2026-12-12').net).toBe(0n);
  });

  it('uses the account timezone to determine the calendar day', () => {
    const instant = new Date('2026-12-10T20:00:00Z');
    expect(dateInTimeZone('Asia/Kolkata', instant)).toBe('2026-12-11');
    expect(dateInTimeZone('America/New_York', instant)).toBe('2026-12-10');
    expect(dateInTimeZone('invalid/timezone', instant)).toBe('2026-12-11');
  });

  it('deducts a refund from its selected category and budget', () => {
    const spending = [
      expense({ amountMinor: 200000 }),
      expense({ kind: 'refund', amountMinor: 150000 }),
    ];
    expect(totals(spending).net).toBe(50000n);
    expect(breakdown(spending, [food])[0].amountMinor).toBe(50000n);
    expect(categorySpending(spending, [food]).positiveTotal).toBe(50000n);
    const [row] = budgetRows(
      spending,
      [food],
      [{ categoryId: 'food', month: '2026-11', limitMinor: 300000, version: 1 }],
      '2026-11',
    );
    expect(row.actualMinor).toBe(50000n);
    expect(row.remainingMinor).toBe(250000n);
  });

  it('does not count income or refunds until reviewed', () => {
    for (const kind of ['income', 'refund'] as const) {
      expect(isCounted(expense({ kind, reviewStatus: 'needs_review' }))).toBe(false);
      expect(isCounted(expense({ kind, reviewStatus: 'confirmed' }))).toBe(true);
    }
    expect(isCounted(expense({ kind: 'expense', reviewStatus: 'needs_review' }))).toBe(true);
  });

  it('does not reduce spending for a refund awaiting review', () => {
    const pending = expense({ kind: 'refund', amountMinor: 150000, reviewStatus: 'needs_review' });
    const spending = [expense({ amountMinor: 200000 }), pending];
    expect(totals(spending).net).toBe(200000n);
    expect(categorySpending(spending, [food]).positiveTotal).toBe(200000n);
    expect(totals([spending[0], { ...pending, reviewStatus: 'confirmed' }]).net).toBe(50000n);
  });

  it('shows net refunds separately when a category is negative', () => {
    const shopping: Category = { id: 'shop', name: 'Shopping', kind: 'expense', color: '#abcdef' };
    const result = categorySpending(
      [
        expense({ amountMinor: 200000 }),
        expense({ kind: 'refund', categoryId: 'shop', amountMinor: 150000 }),
      ],
      [food, shopping],
    );
    expect(result.positiveTotal).toBe(200000n);
    expect(result.credits[0]).toMatchObject({ id: 'shop', amountMinor: -150000n });
    expect(result.net).toBe(50000n);
  });

  it('applies a refund to its own transaction month', () => {
    const spending = [
      expense({ amountMinor: 200000 }),
      expense({ kind: 'refund', date: '2026-12-01', amountMinor: 150000 }),
    ];
    expect(totals(monthTransactions(spending, '2026-11')).net).toBe(200000n);
    expect(totals(monthTransactions(spending, '2026-12')).net).toBe(-150000n);
    expect(totals(spending).net).toBe(50000n);
  });

  it('uses only the selected calendar month and its versioned budget', () => {
    const transactions = [
      expense(),
      expense({ date: '2026-12-01', amountMinor: 99999 }),
      expense({ amountMinor: 1000, kind: 'refund' }),
    ];
    expect(monthTransactions(transactions, '2026-11')).toHaveLength(2);
    const [row] = budgetRows(
      transactions,
      [food],
      [{ categoryId: 'food', month: '2026-11', limitMinor: 10000, version: 4 }],
      '2026-11',
    );
    expect(row.actualMinor).toBe(9000n);
    expect(row.remainingMinor).toBe(1000n);
    expect(row.ratio).toBe(90);
    expect(row.status).toBe('Almost there');
    expect(row.version).toBe(4);
  });

  it('distinguishes a zero budget from an unset budget', () => {
    const [set] = budgetRows(
      [],
      [food],
      [{ categoryId: 'food', month: '2026-11', limitMinor: 0, version: 1 }],
      '2026-11',
    );
    const [unset] = budgetRows([], [food], [], '2026-11');
    expect(set.hasBudget).toBe(true);
    expect(set.status).toBe('On track');
    expect(unset.hasBudget).toBe(false);
    expect(unset.status).toBe('No budget');
  });

  it('preserves the previous month’s final days when comparing unequal months', () => {
    const points = trend([expense({ date: '2026-01-31', amountMinor: 2500 })], '2026-02', 'daily');
    expect(points).toHaveLength(31);
    expect(points[30]).toMatchObject({ current: null, previous: 25 });
    expect(relativeMonth('2026-01', -1)).toBe('2025-12');
    expect(validDate('2026-02-30')).toBe(false);
    expect(validDate('2028-02-29')).toBe(true);
  });

  it('builds a continuous monthly trend across all recorded dates', () => {
    const points = allTimeTrend([
      expense({ date: '2025-11-30', amountMinor: 4000 }),
      expense({ date: '2026-01-02', amountMinor: 10000 }),
      expense({ date: '2026-01-20', amountMinor: 2000, kind: 'refund' }),
      expense({ date: '2026-02-05', amountMinor: 5000, reviewStatus: 'excluded' }),
      expense({ date: '2026-03-05', kind: 'income' }),
    ]);

    expect(points.map((point) => point.current)).toEqual([40, 0, 80, 0, 0]);
    expect(points[0].label).toContain('2025');
    expect(points.at(-1)?.label).toContain('2026');
    expect(allTimeTrend([])).toEqual([]);
  });
});

describe('workbook-compatible CSV export', () => {
  it('quotes embedded delimiters and prevents remarks from becoming spreadsheet formulas', () => {
    const csv = buildTransactionsCSV(
      [expense({ merchant: 'Corner, "Café"', remarks: '=HYPERLINK("example")' })],
      [food],
    );
    expect(csv).toContain('"Date","Year","Month","Category","Amount (INR)","Remarks"');
    expect(csv).toContain('"Corner, ""Café"""');
    expect(csv).toContain('"\'=HYPERLINK(""example"")"');
    expect(csv).toContain('"2026-11-30","2026","November","Food","100.00"');
  });
});
