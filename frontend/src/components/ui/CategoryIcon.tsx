import {
  Banknote,
  Car,
  Coffee,
  Gift,
  GraduationCap,
  HeartPulse,
  House,
  MoreHorizontal,
  Plane,
  Play,
  Repeat,
  ShieldCheck,
  ShoppingBag,
  ShoppingCart,
  Sparkles,
  TrendingUp,
  Wallet,
  Zap,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Category } from '../../types';

const icons: Record<string, LucideIcon> = {
  food: Coffee,
  grocery: ShoppingCart,
  transport: Car,
  utilities: Zap,
  housing: House,
  shopping: ShoppingBag,
  entertainment: Play,
  health: HeartPulse,
  travel: Plane,
  personal: Sparkles,
  education: GraduationCap,
  insurance: ShieldCheck,
  loans: Banknote,
  investments: TrendingUp,
  gifts: Gift,
  subscriptions: Repeat,
  others: MoreHorizontal,
};
const names: Record<string, string> = {
  Food: 'food',
  Grocery: 'grocery',
  Transportation: 'transport',
  'Bills & Utilities': 'utilities',
  'Rent / Housing': 'housing',
  Shopping: 'shopping',
  Entertainment: 'entertainment',
  Healthcare: 'health',
  Travel: 'travel',
  'Personal Care': 'personal',
  Education: 'education',
  Insurance: 'insurance',
  'EMI / Loans': 'loans',
  Investments: 'investments',
  'Gifts & Donations': 'gifts',
  Subscriptions: 'subscriptions',
  Other: 'others',
  Others: 'others',
};

export function safeColor(color?: string): string {
  return color && /^#[0-9a-f]{6}$/i.test(color) ? color : '#9e9e9e';
}

// Keep saved colours unchanged; lift colours that disappear against dark surfaces.
export function displayColor(value?: string): string {
  const color = safeColor(value);
  const rgb = [1, 3, 5].map((index) => parseInt(color.slice(index, index + 2), 16));
  const luminance = (channels: number[]) =>
    channels
      .map((channel) => {
        const value = channel / 255;
        return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
      })
      .reduce((sum, channel, index) => sum + channel * [0.2126, 0.7152, 0.0722][index], 0);
  const background = luminance([35, 35, 35]);
  for (let step = 0; step <= 20; step++) {
    const adjusted = rgb.map((channel) => Math.round(channel + ((255 - channel) * step) / 20));
    if ((luminance(adjusted) + 0.05) / (background + 0.05) >= 3) {
      return `#${adjusted.map((channel) => channel.toString(16).padStart(2, '0')).join('')}`;
    }
  }
  return '#ffffff';
}

export function CategoryIcon({
  category,
  small = false,
}: {
  category?: Category;
  small?: boolean;
}) {
  const name = category?.name?.trim().toLowerCase();
  const matchingName = Object.keys(names).find((item) => item.toLowerCase() === name);
  const Icon =
    icons[category?.icon?.toLowerCase() || ''] ||
    icons[matchingName ? names[matchingName] : ''] ||
    Wallet;
  const color = displayColor(category?.color);
  return (
    <span
      className={`category-icon ${small ? 'small' : ''}`}
      style={{ color, backgroundColor: `${color}13` }}
    >
      <Icon size={small ? 16 : 19} strokeWidth={1.8} aria-hidden="true" />
    </span>
  );
}
