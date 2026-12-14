// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import {
    decodeLayoutState,
    LAYOUT_STORAGE_KEY,
    loadLayout,
    saveLayout,
} from '../src/client/layout/store';
import { EMPTY_LAYOUT, groupsInOrder, makeGroup } from '../src/client/layout/tree';

const group = (id: string, tabs: string[], shown = tabs[0], collapsed?: boolean) => ({
    type: 'group',
    id,
    tabs,
    shown,
    ...(collapsed ? { collapsed } : {}),
});

const split = (children: unknown[], weights = children.map(() => 1)) => ({
    type: 'split',
    direction: 'row',
    children,
    weights,
});

describe('layout persistence decoder', () => {
    afterEach(() => {
        localStorage.clear();
        vi.restoreAllMocks();
    });

    it('accepts an old blob without locked/views and defaults them', () => {
        const decoded = decodeLayoutState({
            root: group('g1', ['s:a', 's:b']),
            recent: ['s:b', 's:a'],
            maximized: null,
        });
        expect(decoded).not.toBeNull();
        expect(decoded!.locked).toEqual([]);
        expect(decoded!.views).toEqual({});
        expect(decoded!.recent).toEqual(['s:b', 's:a']);
        expect(groupsInOrder(decoded!.root)[0]!.tabs).toEqual(['s:a', 's:b']);
    });

    it('round-trips through localStorage', () => {
        const state = {
            ...EMPTY_LAYOUT,
            root: makeGroup(['s:a']),
            recent: ['s:a'],
            locked: ['s:a'],
        };
        saveLayout(state);
        expect(loadLayout()).toEqual(state);
    });

    it('rejects malformed roots, arrays, keys, weights and duplicate ids/tabs', () => {
        expect(decodeLayoutState({ root: 'nope' })).toBeNull();
        expect(decodeLayoutState({ root: group('g1', 's:a' as never) })).toBeNull();
        expect(decodeLayoutState({ root: group('g1', ['bad']) })).toBeNull();
        expect(
            decodeLayoutState({ root: split([group('g1', ['s:a']), group('g2', ['s:b'])], [0, 1]) })
        ).toBeNull();
        expect(
            decodeLayoutState({ root: split([group('g1', ['s:a']), group('g1', ['s:b'])]) })
        ).toBeNull();
        expect(
            decodeLayoutState({ root: split([group('g1', ['s:a']), group('g2', ['s:a'])]) })
        ).toBeNull();
        expect(decodeLayoutState({ root: group('g1', ['s:a'], 's:b') })).not.toBeNull();
    });

    it('rejects layouts above the pane/tab limits', () => {
        const seven = Array.from({ length: 7 }, (_, index) => group(`g${index}`, [`s:${index}`]));
        expect(decodeLayoutState({ root: split(seven) })).toBeNull();
        const manyTabs = Array.from({ length: 13 }, (_, index) => `s:${index}`);
        expect(decodeLayoutState({ root: group('g1', manyTabs) })).toBeNull();
    });

    it('filters auxiliary fields to open tabs and valid panes', () => {
        const decoded = decodeLayoutState({
            root: split([group('g1', ['s:a'], 's:a', true), group('g2', ['s:b'])]),
            recent: ['s:gone', 's:a', 's:a'],
            locked: ['s:a', 's:gone'],
            maximized: 'g-missing',
            views: { a: 'chat', gone: 'chat', b: 3 },
        });
        expect(decoded!.recent).toEqual(['s:a']);
        expect(decoded!.locked).toEqual(['s:a']);
        expect(decoded!.maximized).toBeNull();
        expect(decoded!.views).toEqual({ a: 'chat' });
        expect(groupsInOrder(decoded!.root)[0]!.collapsed).toBe(true);
    });

    it('ignores unreadable JSON and quota-denied writes', () => {
        localStorage.setItem(LAYOUT_STORAGE_KEY, '{');
        expect(loadLayout()).toBeNull();
        vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
            throw new Error('quota');
        });
        expect(() => saveLayout({ ...EMPTY_LAYOUT, root: makeGroup(['s:a']) })).not.toThrow();
    });
});
