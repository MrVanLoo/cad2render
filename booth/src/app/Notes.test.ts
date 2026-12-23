import { describe, expect, it } from 'vitest';
import { check, countNotes, info, inOrder } from './Notes';

describe('notes', () => {
  it('puts what to check first and keeps the order otherwise', () => {
    expect(inOrder([info('a'), check('b'), info('c'), check('d')]).map((n) => n.text)).toEqual(['b', 'd', 'a', 'c']);
  });
  it('counts them, and how many to check', () => {
    expect(countNotes([info('a')])).toBe('1 note');
    expect(countNotes([info('a'), check('b'), check('c')])).toBe('3 notes, 2 to check');
  });
});
