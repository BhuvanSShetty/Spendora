import type { Budget } from '../types';

export interface BudgetCopyResult {
  sourceCount: number;
  copied: number;
  skipped: number;
  unavailable: number;
  remaining: number;
  error?: string;
  refreshFailed?: boolean;
}

/** Save limits one at a time using the destination versions supplied by the API. */
export async function copyBudgetLimits(
  source: Budget[],
  destination: Budget[],
  availableCategories: Set<string>,
  replace: boolean,
  save: (budget: Budget, expectedVersion: number) => Promise<void>,
): Promise<BudgetCopyResult> {
  const existing = new Map(destination.map((budget) => [budget.categoryId, budget]));
  const unavailable = source.filter((budget) => !availableCategories.has(budget.categoryId)).length;
  const eligible = source.filter((budget) => availableCategories.has(budget.categoryId));
  const skipped = replace ? 0 : eligible.filter((budget) => existing.has(budget.categoryId)).length;
  const pending = eligible.filter((budget) => replace || !existing.has(budget.categoryId));
  let copied = 0;
  for (const item of pending) {
    try {
      await save(item, existing.get(item.categoryId)?.version ?? 0);
      copied++;
    } catch (error) {
      return {
        sourceCount: source.length,
        copied,
        skipped,
        unavailable,
        remaining: pending.length - copied - 1,
        error: error instanceof Error ? error.message : 'Could not save this budget.',
      };
    }
  }
  return { sourceCount: source.length, copied, skipped, unavailable, remaining: 0 };
}
