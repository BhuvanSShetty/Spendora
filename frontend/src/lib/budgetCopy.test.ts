import { describe, expect, it, vi } from 'vitest';
import { copyBudgetLimits } from './budgetCopy';
import type { Budget } from '../types';

const entry = (categoryId: string, version: number, limitMinor = 10000): Budget => ({
  categoryId,
  month: '2026-11',
  limitMinor,
  version,
});

describe('copying category budgets', () => {
  const source = [entry('food', 1), entry('travel', 3, 0), entry('removed', 1)];
  const destination = [entry('food', 7, 20000)];
  const categories = new Set(['food', 'travel']);

  it('keeps existing limits by default and copies zero limits', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const result = await copyBudgetLimits(source, destination, categories, false, save);
    expect(save).toHaveBeenCalledOnce();
    expect(save).toHaveBeenCalledWith(source[1], 0);
    expect(result).toEqual({ sourceCount: 3, copied: 1, skipped: 1, unavailable: 1, remaining: 0 });
  });

  it('uses the destination version when replacement is selected', async () => {
    const save = vi.fn().mockResolvedValue(undefined);
    const result = await copyBudgetLimits(source, destination, categories, true, save);
    expect(save).toHaveBeenNthCalledWith(1, source[0], 7);
    expect(save).toHaveBeenNthCalledWith(2, source[1], 0);
    expect(result.copied).toBe(2);
  });

  it('stops and reports partial progress after a failed save', async () => {
    const items = [entry('a', 1), entry('b', 1), entry('c', 1)];
    const save = vi
      .fn()
      .mockResolvedValueOnce(undefined)
      .mockRejectedValueOnce(new Error('version conflict'));
    const result = await copyBudgetLimits(items, [], new Set(['a', 'b', 'c']), false, save);
    expect(save).toHaveBeenCalledTimes(2);
    expect(result).toMatchObject({ copied: 1, remaining: 1, error: 'version conflict' });
  });
});
