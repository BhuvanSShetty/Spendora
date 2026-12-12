import { describe, expect, it } from 'vitest';
import { greetingForTime } from './dates';

describe('greetingForTime', () => {
  it('uses the account timezone and changes at noon and 5 pm', () => {
    expect(greetingForTime('Asia/Kolkata', new Date('2026-12-12T06:29:00Z'))).toBe('Good morning');
    expect(greetingForTime('Asia/Kolkata', new Date('2026-12-12T06:30:00Z'))).toBe(
      'Good afternoon',
    );
    expect(greetingForTime('Asia/Kolkata', new Date('2026-12-12T11:30:00Z'))).toBe('Good evening');
    expect(greetingForTime('America/New_York', new Date('2026-12-12T11:30:00Z'))).toBe(
      'Good morning',
    );
  });

  it('falls back to the default timezone when the saved timezone is invalid', () => {
    expect(greetingForTime('invalid', new Date('2026-12-12T11:30:00Z'))).toBe('Good evening');
  });
});
