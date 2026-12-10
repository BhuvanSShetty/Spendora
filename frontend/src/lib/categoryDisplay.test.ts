import { describe, expect, it } from 'vitest';
import { displayColor, safeColor } from '../components/ui/CategoryIcon';

describe('category display colours', () => {
  it('brightens very dark colours without changing the stored colour helper', () => {
    expect(safeColor('#38210f')).toBe('#38210f');
    expect(displayColor('#38210f')).not.toBe('#38210f');
    expect(displayColor('#ccff33')).toBe('#ccff33');
  });
  it('uses a readable fallback for invalid values', () => {
    expect(displayColor('invalid')).toBe('#9e9e9e');
  });
});
