import { describe, expect, it } from 'vitest';

import { fitSizes, moveDivider, weightsOf } from '../src/client/layout/geometry';

describe('sizes along one axis', () => {
    it('are equal for equal weights and follow the weights otherwise', () => {
        expect(fitSizes([1, 1], 994)).toEqual([497, 497]);
        expect(fitSizes([3, 1], 1000)).toEqual([680, 320]);
        const [left, right] = fitSizes([2, 1], 1000);
        expect(left! / right!).toBeGreaterThan(1.99);
    });

    it('lift a small child to its minimum and take the difference from the others', () => {
        const sizes = fitSizes([0.1, 1, 1], 988);
        expect(sizes[0]).toBe(320);
        expect(sizes.reduce((a, b) => a + b, 0)).toBe(988);
        expect(Math.min(...sizes)).toBeGreaterThanOrEqual(320);
    });

    it('respect a minimum per child (a row of three groups inside a column)', () => {
        const sizes = fitSizes([1, 1], 1300, [972, 320]);
        expect(sizes).toEqual([972, 328]);
    });

    it('keep a divider drag between the neighbours and above their minimums', () => {
        expect(moveDivider([400, 400, 400], 0, 440)).toEqual([440, 360, 400]);
        expect(moveDivider([400, 400, 400], 0, 900)).toEqual([480, 320, 400]);
        expect(moveDivider([400, 400, 400], 1, 100)).toEqual([400, 320, 480]);
        expect(moveDivider([300, 300], 0, 10, [200, 200])).toEqual([200, 400]);
    });

    it('average one when stored', () => {
        const weights = weightsOf([500, 250, 250]);
        expect(weights.reduce((a, b) => a + b, 0)).toBeCloseTo(3, 2);
    });
});

describe('moving a divider in a cramped pair', () => {
    it('keeps sizes non-negative and the pair sum intact when minimums do not fit', () => {
        const next = moveDivider([128, 128], 0, 300, [320, 320]);
        expect(next).toHaveLength(2);
        expect(next[0]! + next[1]!).toBe(256);
        expect(next[0]!).toBeGreaterThanOrEqual(0);
        expect(next[1]!).toBeGreaterThanOrEqual(0);
    });

    it('honors unequal minimums when the pair can fit them', () => {
        const next = moveDivider([50, 50], 0, 0, [1, 3]);
        expect(next[0]! + next[1]!).toBe(100);
        expect(next[0]!).toBe(1);
        expect(next[1]!).toBe(99);
    });

    it('scales unequal minimums when even they cannot fit', () => {
        const next = moveDivider([1, 1], 0, 0, [1, 3]);
        expect(next[0]! + next[1]!).toBe(2);
        expect(next[0]!).toBeGreaterThanOrEqual(0);
        expect(next[1]!).toBeGreaterThanOrEqual(0);
    });

    it('ignores a non-positive pair instead of dividing by zero', () => {
        expect(moveDivider([0, 0], 0, 10, [320, 320])).toEqual([0, 0]);
    });
});
