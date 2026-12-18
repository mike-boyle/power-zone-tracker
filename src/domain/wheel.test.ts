import { describe, expect, it } from 'bun:test';
import { WHEEL_STYLES, angleAt, heartRateRings, sectorPath, wheelArcs, wheelPoint } from './wheel';
import { parseIntervals } from './ride';

const TURN = Math.PI * 2;

describe('wheelArcs', () => {
  const ride = parseIntervals('1@5 3@10 5@5');
  const arcs = wheelArcs(ride, 'solid');

  it('gives each interval a sweep matching its share of the ride', () => {
    const sweeps = arcs.map((a) => a.to - a.from);
    // The middle interval is twice as long as the others (less the same gap).
    expect(sweeps[1]! - sweeps[0]!).toBeCloseTo(TURN / 4);
    expect(sweeps[0]).toBeCloseTo(sweeps[2]!);
  });

  it('runs clockwise from the top in ride order', () => {
    expect(arcs[0]!.from).toBeGreaterThan(0);
    expect(arcs[0]!.from).toBeLessThan(0.05);
    for (let i = 1; i < arcs.length; i++) {
      expect(arcs[i]!.from).toBeGreaterThan(arcs[i - 1]!.to);
    }
    expect(arcs[2]!.to).toBeLessThan(TURN);
  });

  it('reaches further out for harder zones, inside the band', () => {
    expect(arcs[0]!.outer).toBeLessThan(arcs[1]!.outer);
    expect(arcs[1]!.outer).toBeLessThan(arcs[2]!.outer);
    for (const a of arcs) {
      expect(a.inner).toBe(WHEEL_STYLES.solid.inner);
      expect(a.outer).toBeLessThanOrEqual(WHEEL_STYLES.solid.outer);
    }
  });

  it('keeps a short sprint in a long ride visible', () => {
    const [, sprint] = wheelArcs(parseIntervals('2@45 7@0:10 2@44:50'), 'solid');
    const fullSweep = angleAt(10, 90 * 60);
    expect(sprint!.to - sprint!.from).toBeGreaterThan(fullSweep * 0.6);
  });
});

describe('wheel geometry', () => {
  it('puts the start at 12 o’clock and a quarter ride at 3 o’clock', () => {
    expect(wheelPoint(50, angleAt(0, 100))).toMatchObject({ x: 0, y: -50 });
    const quarter = wheelPoint(50, angleAt(25, 100));
    expect(quarter.x).toBeCloseTo(50);
    expect(quarter.y).toBeCloseTo(0);
  });

  it('clamps positions outside the ride', () => {
    expect(angleAt(-5, 100)).toBe(0);
    expect(angleAt(500, 100)).toBeCloseTo(TURN);
    expect(angleAt(5, 0)).toBe(0);
  });

  it('draws a sector, using the large arc only past half a turn', () => {
    const small = sectorPath({ from: 0, to: 1, inner: 50, outer: 90 });
    expect(small).toMatch(/^M0 -90A90 90 0 0 1 /);
    expect(sectorPath({ from: 0, to: 4, inner: 50, outer: 90 })).toContain('A90 90 0 1 1 ');
  });

  it('still draws a ride that is a single interval', () => {
    const [only] = wheelArcs(parseIntervals('2@20'), 'mini');
    // The arc must end a hair short of where it starts, or SVG draws nothing.
    expect(sectorPath(only!)).toMatch(/^M0 -76\.44A76\.44 76\.44 0 1 1 -0\.01 -76\.44L/);
  });
});

describe('heartRateRings', () => {
  it('is empty without readings', () => {
    expect(heartRateRings([], 5, 600, 'hub')).toEqual([]);
    expect(heartRateRings([null, null], 5, 600, 'hub')).toEqual([]);
  });

  it('splits the line where readings are missing', () => {
    const rings = heartRateRings([120, 125, null, 140], 5, 600, 'hub');
    expect(rings).toHaveLength(2);
    expect(rings[0]!.split(' ')).toHaveLength(2);
    // The lone reading is doubled so it draws as a dot.
    const [a, b] = rings[1]!.split(' ');
    expect(a).toBe(b);
  });

  it('draws higher heart rates further out', () => {
    const [ring] = heartRateRings([100, 170], 5, 600, 'hub');
    const radii = ring!
      .split(' ')
      .map((p) => Math.hypot(...(p.split(',').map(Number) as [number, number])));
    expect(radii[1]!).toBeGreaterThan(radii[0]!);
    expect(radii[0]!).toBeGreaterThanOrEqual(WHEEL_STYLES.hub.inner);
    expect(radii[1]!).toBeLessThanOrEqual(WHEEL_STYLES.hub.outer);
  });
});
