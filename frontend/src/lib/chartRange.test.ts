import { describe, expect, it } from 'vitest';
import { chartRangeTransactions } from './analytics';
import type { Transaction } from '../types';

const transactions = ['2026-11-29', '2026-11-30', '2026-12-01', '2026-12-06', '2026-12-07'].map(
  (date) => ({ date }) as Transaction,
);
describe('analytics chart ranges', () => {
  it('uses the current Monday through Sunday, even across months', () => {
    expect(
      chartRangeTransactions(transactions, 'week', '2026-12', '2026-12-03').map(
        (item) => item.date,
      ),
    ).toEqual(['2026-11-30', '2026-12-01', '2026-12-06']);
  });
  it('uses the selected month independently of the current week', () => {
    expect(
      chartRangeTransactions(transactions, 'month', '2026-11', '2026-12-03').map(
        (item) => item.date,
      ),
    ).toEqual(['2026-11-29', '2026-11-30']);
  });
  it('includes all dates for all time', () => {
    expect(chartRangeTransactions(transactions, 'all', '2026-12', '2026-12-03')).toHaveLength(5);
  });
});
