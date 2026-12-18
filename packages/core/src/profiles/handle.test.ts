import { describe, expect, it } from 'bun:test';
import { handleProblem } from './handle';

describe('handleProblem', () => {
  it('accepts lowercase words, digits and single hyphens', () => {
    for (const ok of ['sam', 'sam-cooks', 'a1b', 'x'.repeat(30)]) expect(handleProblem(ok)).toBeNull();
  });

  it('refuses a handle that is too short or too long', () => {
    expect(handleProblem('ab')).toBe('length');
    expect(handleProblem('x'.repeat(31))).toBe('length');
  });

  it('refuses capitals, spaces, symbols and misplaced hyphens', () => {
    for (const bad of ['Sam', 'sam cooks', 'sam_cooks', '-sam', 'sam-', 'sa--m', 'sám']) {
      expect(handleProblem(bad)).toBe('shape');
    }
  });

  it('refuses reserved words', () => {
    for (const word of ['admin', 'settings', 'tanoor']) expect(handleProblem(word)).toBe('reserved');
  });
});
