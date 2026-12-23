import { describe, expect, it } from 'vitest';
import { tabForKey } from './Tabs';

describe('tabForKey', () => {
  it('moves with the arrows and wraps at both ends', () => {
    expect(tabForKey('ArrowRight', 'Render')).toBe('Camera');
    expect(tabForKey('ArrowRight', 'Parts')).toBe('Render');
    expect(tabForKey('ArrowLeft', 'Render')).toBe('Parts');
  });
  it('jumps with Home and End, and ignores other keys', () => {
    expect(tabForKey('Home', 'Scene')).toBe('Render');
    expect(tabForKey('End', 'Scene')).toBe('Parts');
    expect(tabForKey('ArrowDown', 'Scene')).toBeNull();
    expect(tabForKey('Tab', 'Scene')).toBeNull();
  });
});
