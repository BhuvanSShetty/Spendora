import { Banknote, Car, Coffee, Gift, GraduationCap, HeartPulse, House, MoreHorizontal, Plane, Play, Repeat, ShieldCheck, ShoppingBag, ShoppingCart, Sparkles, TrendingUp, Wallet, Zap } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Category } from '../../types';

const icons: Record<string, LucideIcon> = { food: Coffee, grocery: ShoppingCart, transport: Car, utilities: Zap, housing: House, shopping: ShoppingBag, entertainment: Play, health: HeartPulse, travel: Plane, personal: Sparkles, education: GraduationCap, insurance: ShieldCheck, loans: Banknote, investments: TrendingUp, gifts: Gift, subscriptions: Repeat, others: MoreHorizontal };
const names: Record<string, string> = { Food: 'food', Grocery: 'grocery', Transportation: 'transport', 'Bills & Utilities': 'utilities', 'Rent / Housing': 'housing', Shopping: 'shopping', Entertainment: 'entertainment', Healthcare: 'health', Travel: 'travel', 'Personal Care': 'personal', Education: 'education', Insurance: 'insurance', 'EMI / Loans': 'loans', Investments: 'investments', 'Gifts & Donations': 'gifts', Subscriptions: 'subscriptions', Others: 'others' };

export function safeColor(color?: string): string { return color && /^#[0-9a-f]{6}$/i.test(color) ? color : '#9e9e9e'; }

export function CategoryIcon({ category, small = false }: { category?: Category; small?: boolean }) {
  const Icon = icons[category?.icon || names[category?.name || '']] || Wallet;
  const color = safeColor(category?.color);
  return <span className={`category-icon ${small ? 'small' : ''}`} style={{ color, backgroundColor: `${color}13` }}><Icon size={small ? 16 : 19} strokeWidth={1.8} aria-hidden="true" /></span>;
}
