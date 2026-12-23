import { describe, expect, it } from 'vitest';
import { squarePhotoCrop } from './profilePhoto';

describe('profile photo crop', () => {
  it('centers landscape and portrait photos', () => {
    expect(squarePhotoCrop(1200, 800)).toEqual({ x: 200, y: 0, size: 800 });
    expect(squarePhotoCrop(800, 1200)).toEqual({ x: 0, y: 200, size: 800 });
    expect(squarePhotoCrop(500, 500)).toEqual({ x: 0, y: 0, size: 500 });
  });
});
