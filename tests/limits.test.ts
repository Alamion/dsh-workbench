import { describe, expect, it } from 'vitest';

import { canAddPane, canAddTab, MAX_GROUPS, MAX_OPEN_TABS } from '../src/client/layout/limits';

describe('workspace limits', () => {
    it('allows panes up to six groups', () => {
        expect(canAddPane(1)).toBe(true);
        expect(canAddPane(MAX_GROUPS - 1)).toBe(true);
        expect(canAddPane(MAX_GROUPS)).toBe(false);
        expect(canAddPane(MAX_GROUPS + 1)).toBe(false);
    });

    it('allows tabs up to twelve open sessions', () => {
        expect(canAddTab(0)).toBe(true);
        expect(canAddTab(MAX_OPEN_TABS - 1)).toBe(true);
        expect(canAddTab(MAX_OPEN_TABS)).toBe(false);
    });
});
