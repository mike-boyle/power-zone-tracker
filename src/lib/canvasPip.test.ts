import { describe, expect, it } from 'bun:test';
import { heightForWindow } from './canvasPip';

describe('heightForWindow', () => {
  it('reshapes a 16:9 canvas to a 3:2 window', () => {
    // 960 × 313 ÷ 470
    expect(heightForWindow(960, 540, { width: 470, height: 313 })).toBe(639);
  });

  it('leaves a canvas that already matches, give or take rounding', () => {
    expect(heightForWindow(960, 540, { width: 320, height: 180 })).toBeNull();
    expect(heightForWindow(960, 540, { width: 285, height: 161 })).toBeNull();
  });

  it('goes back when the window does', () => {
    expect(heightForWindow(960, 639, { width: 320, height: 180 })).toBe(540);
  });

  it('ignores sizes that make no sense', () => {
    expect(heightForWindow(960, 540, { width: 0, height: 0 })).toBeNull();
    expect(heightForWindow(960, 540, { width: 300, height: 0 })).toBeNull();
    // Mid-animation, or filling the screen.
    expect(heightForWindow(960, 540, { width: 412, height: 915 })).toBeNull();
    expect(heightForWindow(960, 540, { width: 900, height: 100 })).toBeNull();
  });
});
