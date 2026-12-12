import { describe, expect, it } from 'vitest';
import { scrollTourProgress } from './scrollTour';

describe('scrollTourProgress', () => {
  const chapters = [0, 100, 200, 300];

  it('holds a screen steady while its chapter is being read', () => {
    expect(scrollTourProgress(chapters, -50)).toBe(0);
    expect(scrollTourProgress(chapters, 60)).toBe(0);
    expect(scrollTourProgress(chapters, 160)).toBe(1);
  });

  it('smoothly transitions between screens and stops at the final one', () => {
    expect(scrollTourProgress(chapters, 84)).toBeCloseTo(0.5);
    expect(scrollTourProgress(chapters, 184)).toBeCloseTo(1.5);
    expect(scrollTourProgress(chapters, 400)).toBe(3);
  });
});
