import { describe, expect, it } from 'vitest';
import { tabForKey } from './Tabs';

describe('tabForKey', () => {
  it('moves with the arrows and wraps at both ends', () => {
    expect(tabForKey('ArrowRight', 'Render')).toBe('Camera');
    expect(tabForKey('ArrowRight', 'Motion')).toBe('Render');
    expect(tabForKey('ArrowLeft', 'Render')).toBe('Motion');
  });
  it('jumps with Home and End, and ignores other keys', () => {
    expect(tabForKey('Home', 'Scene')).toBe('Render');
    expect(tabForKey('End', 'Scene')).toBe('Motion');
    expect(tabForKey('ArrowDown', 'Scene')).toBeNull();
    expect(tabForKey('Tab', 'Scene')).toBeNull();
  });
});
