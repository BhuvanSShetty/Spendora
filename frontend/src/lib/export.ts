import type { Category, Transaction } from '../types';
import { MONTHS } from './dates';
import { moneyInput } from './money';

function csvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replaceAll('"', '""')}"`;
}

export function buildTransactionsCSV(transactions: Transaction[], categories: Category[]): string {
  const rows = [
    [
      'Date',
      'Year',
      'Month',
      'Category',
      'Amount (INR)',
      'Remarks',
      'Merchant',
      'Type',
      'Review status',
    ],
    ...transactions.map((item) => [
      item.date,
      item.date.slice(0, 4),
      MONTHS[Number(item.date.slice(5, 7)) - 1],
      categories.find((category) => category.id === item.categoryId)?.name ?? 'Uncategorised',
      moneyInput(item.amountMinor),
      item.remarks,
      item.merchant,
      item.kind,
      item.reviewStatus,
    ]),
  ];
  return '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n');
}

export function exportTransactions(
  transactions: Transaction[],
  categories: Category[],
  month: string,
) {
  const blob = new Blob([buildTransactionsCSV(transactions, categories)], {
    type: 'text/csv;charset=utf-8;',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `Spendora-transactions-${month}.csv`;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
