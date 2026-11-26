export type Density = 'comfortable' | 'compact';

export const transactionRowsPerPage: Record<Density, number> = {
  comfortable: 8,
  compact: 12,
};
