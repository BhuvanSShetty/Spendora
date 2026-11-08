import type { Category, Transaction, WorkspaceData } from '../types';

// Fictional sample records. No personal workbook rows, remarks, or loan names are bundled.
export const demoCategories: Category[] = [
  { id: 'food', name: 'Food', color: '#7462e8', kind: 'expense', icon: 'food' },
  { id: 'grocery', name: 'Grocery', color: '#32b991', kind: 'expense', icon: 'grocery' },
  { id: 'transport', name: 'Transportation', color: '#4e97e9', kind: 'expense', icon: 'transport' },
  { id: 'utilities', name: 'Bills & Utilities', color: '#e9ac59', kind: 'expense', icon: 'utilities' },
  { id: 'housing', name: 'Rent / Housing', color: '#9c85dc', kind: 'expense', icon: 'housing' },
  { id: 'shopping', name: 'Shopping', color: '#ef8b9c', kind: 'expense', icon: 'shopping' },
  { id: 'entertainment', name: 'Entertainment', color: '#66b7c4', kind: 'expense', icon: 'entertainment' },
  { id: 'health', name: 'Healthcare', color: '#df8282', kind: 'expense', icon: 'health' },
  { id: 'travel', name: 'Travel', color: '#5fa6be', kind: 'expense', icon: 'travel' },
  { id: 'personal', name: 'Personal Care', color: '#c38acf', kind: 'expense', icon: 'personal' },
  { id: 'education', name: 'Education', color: '#7e9c71', kind: 'expense', icon: 'education' },
  { id: 'insurance', name: 'Insurance', color: '#789ca7', kind: 'expense', icon: 'insurance' },
  { id: 'loans', name: 'EMI / Loans', color: '#a58bc2', kind: 'expense', icon: 'loans' },
  { id: 'investments', name: 'Investments', color: '#76a68d', kind: 'expense', icon: 'investments' },
  { id: 'gifts', name: 'Gifts & Donations', color: '#d99b75', kind: 'expense', icon: 'gifts' },
  { id: 'subscriptions', name: 'Subscriptions', color: '#8e91c8', kind: 'expense', icon: 'subscriptions' },
  { id: 'others', name: 'Others', color: '#a4a7b8', kind: 'expense', icon: 'others' },
  { id: 'income', name: 'Income', color: '#32b991', kind: 'income' },
];

const limits = [6500, 4500, 3000, 2200, 12000, 4000, 1500, 1200, 2500, 1500, 1200, 1800, 3500, 3000, 1500, 1400, 1000];

export function createDemoWorkspace(): WorkspaceData {
  const transactions: Transaction[] = [];
  for (const [index, month] of ['2026-09', '2026-10', '2026-11', '2026-12'].entries()) {
    const dayCount = month.endsWith('12') ? 5 : month.endsWith('10') ? 31 : 30;
    const factor = [0.91, 1.09, 1, 0.98][index];
    const add = (day: number, categoryId: string | null, amount: number, merchant: string, remarks: string, kind: Transaction['kind'] = 'expense', review = false) => {
      if (day > dayCount) return;
      transactions.push({
        id: `demo-${month}-${String(day).padStart(2, '0')}-${transactions.length}`,
        accountId: day % 4 === 0 ? 'card' : 'bank', categoryId,
        amountMinor: Math.round(amount * 100 * factor), currency: 'INR', kind,
        date: `${month}-${String(day).padStart(2, '0')}`, merchant, remarks,
        reviewStatus: review ? 'needs_review' : 'confirmed', postingStatus: 'posted', version: 1,
      });
    };
    for (let day = 1; day <= dayCount; day++) {
      if (day % 3 !== 0) add(day, 'food', 120 + (day * 37) % 310, ['Corner Café', 'The Lunch Room', 'Daily Bowl', 'Little Bakery'][day % 4], ['Lunch', 'Coffee and a snack', 'Dinner', 'Breakfast'][day % 4], 'expense', month === '2026-11' && day >= 27);
      if (day % 4 === 1) add(day, 'transport', 110 + (day * 23) % 240, 'City Ride', 'Commute');
      if (day % 7 === 2) add(day, 'grocery', 650 + (day * 31) % 850, 'Fresh Market', 'Weekly groceries');
    }
    add(1, 'housing', 12000, 'Monthly rent', 'Home');
    add(3, 'subscriptions', 649, 'Music & more', 'Monthly subscription');
    add(6, 'utilities', 1299, 'Home Internet', 'Broadband');
    add(8, 'shopping', 2199, 'Everyday Store', 'Home essentials');
    add(10, 'loans', 3200, 'Monthly EMI', 'Scheduled repayment');
    add(12, 'subscriptions', 299, 'Cloud storage', 'Monthly subscription');
    add(14, 'entertainment', 850, 'Cinema House', 'Weekend movie');
    add(16, 'personal', 750, 'The Grooming Room', 'Personal care');
    add(18, 'utilities', 780, 'Electricity', 'Monthly bill');
    add(19, 'gifts', 1200, 'A small thank you', 'Birthday gift');
    add(21, 'shopping', 1599, 'Studio Goods', 'Clothing');
    add(23, 'health', 460, 'Neighbourhood Pharmacy', 'Essentials');
    add(25, 'travel', 1800, 'Weekend Express', 'A day away');
    add(26, 'shopping', 399, 'Studio Goods', 'Returned item', 'refund');
    add(28, null, 350, 'UPI payment', '', 'expense', true);
    add(29, 'education', 699, 'Learning Studio', 'A new course', 'expense', month === '2026-11');
    add(30, 'food', 590, 'Sunday Table', 'Dinner with friends', 'expense', month === '2026-11');
    add(1, 'income', 72000, 'Monthly salary', 'Income', 'income');
    add(15, null, 5000, 'Savings transfer', 'Between my accounts', 'transfer');
  }
  return {
    transactions,
    categories: demoCategories,
    accounts: [
      { id: 'bank', name: 'Everyday account', kind: 'bank', maskedReference: '•• 4821' },
      { id: 'card', name: 'Everyday card', kind: 'credit_card', maskedReference: '•• 9014' },
      { id: 'cash', name: 'Cash', kind: 'cash', maskedReference: '' },
    ],
    budgets: ['2026-09', '2026-10', '2026-11', '2026-12'].flatMap((month) => demoCategories.filter((c) => c.kind === 'expense').map((category, index) => ({ categoryId: category.id, month, limitMinor: limits[index] * 100, version: 1 }))),
    loans: [
      { id: 'loan-1', name: 'Jamie', amountMinor: 500000, repaidMinor: 200000, direction: 'lent', date: '2026-11-08', note: 'Weekend plans' },
      { id: 'loan-2', name: 'Sam', amountMinor: 250000, repaidMinor: 250000, direction: 'lent', date: '2026-10-21', note: 'Settled up' },
      { id: 'loan-3', name: 'Robin', amountMinor: 300000, repaidMinor: 100000, direction: 'borrowed', date: '2026-11-18', note: 'Shared booking' },
    ],
    credentials: [],
    captures: [],
    profile: { name: 'Alex', timezone: 'Asia/Kolkata', captureEnabled: true },
  };
}
