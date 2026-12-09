import { describe, expect, it } from 'vitest';
import { deepEqual } from './deep-equal';

describe('deepEqual', () => {
  it('ignores key order, as chrome.storage sorts keys', () => {
    expect(deepEqual({ zeta: 1, alpha: { b: 2, a: [1, 2] } }, { alpha: { a: [1, 2], b: 2 }, zeta: 1 })).toBe(true);
  });

  it('ignores undefined fields, as chrome.storage drops them', () => {
    expect(deepEqual({ sound: 'chime', customSound: undefined }, { sound: 'chime' })).toBe(true);
  });

  it('spots real differences', () => {
    expect(deepEqual({ a: 1 }, { a: 2 })).toBe(false);
    expect(deepEqual([1, 2], [2, 1])).toBe(false);
    expect(deepEqual({ a: [] }, { a: {} })).toBe(false);
    expect(deepEqual({ a: 1 }, { a: 1, b: null })).toBe(false);
  });
});
