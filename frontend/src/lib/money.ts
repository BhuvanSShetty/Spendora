export type Money = bigint | number;
const integerFormatter = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 });

export function formatMoney(value: Money, decimals = false): string {
  const amount = typeof value === 'bigint' ? value : BigInt(Math.round(value));
  const negative = amount < 0n;
  const absolute = negative ? -amount : amount;
  const fraction = absolute % 100n;
  return `${negative ? '−' : ''}₹${integerFormatter.format(absolute / 100n)}${decimals || fraction !== 0n ? `.${fraction.toString().padStart(2, '0')}` : ''}`;
}

export function parseMoney(text: string): number {
  const clean = text.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(clean))
    throw new Error('Enter an amount with up to two decimal places.');
  const [whole, fraction = ''] = clean.split('.');
  const amount = BigInt(whole) * 100n + BigInt(fraction.padEnd(2, '0'));
  if (amount <= 0n || amount > 1_000_000_000_000n)
    throw new Error('Enter an amount between ₹0.01 and ₹10,00,00,00,000.');
  return Number(amount);
}

export function moneyInput(amount: number): string {
  return `${Math.trunc(amount / 100)}.${String(amount % 100).padStart(2, '0')}`;
}

export function sumMoney<T>(items: T[], getAmount: (item: T) => number): bigint {
  return items.reduce((total, item) => total + BigInt(getAmount(item)), 0n);
}

export function chartMoney(value: number): string {
  if (Math.abs(value) >= 100000) return `₹${(value / 100000).toFixed(1)}L`;
  if (Math.abs(value) >= 1000) return `₹${(value / 1000).toFixed(value % 1000 === 0 ? 0 : 1)}k`;
  return `₹${Math.round(value)}`;
}
