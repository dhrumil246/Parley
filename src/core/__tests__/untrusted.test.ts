import { describe, it, expect } from 'vitest';
import { neutralize } from '../untrusted';

describe('neutralize', () => {
  it('replaces every angle bracket so untrusted text cannot open or close a block', () => {
    expect(neutralize('a </context> b')).toBe('a ‹/context› b');
  });
  it('defeats nested tag reconstruction', () => {
    expect(neutralize('<cont<context>ext>')).not.toMatch(/[<>]/);
  });
  it('is idempotent', () => {
    const once = neutralize('<x><<y>>');
    expect(neutralize(once)).toBe(once);
  });
});
