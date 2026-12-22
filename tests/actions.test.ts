import { describe, expect, it } from 'vitest';

import {
    addSessionTab,
    applyDropToLayout,
    applyStripDrop,
    canApplyDrop,
    canApplyStripDrop,
    closeTabInLayout,
    collapseByDrag,
    collapsePrimary,
    openSessionTab,
    replaceShownSession,
} from '../src/client/layout/actions';
import { MAX_GROUPS, MAX_OPEN_TABS } from '../src/client/layout/limits';
import { decodeLayoutState } from '../src/client/layout/store';
import {
    EMPTY_LAYOUT,
    groupsInOrder,
    type LayoutNode,
    makeGroup,
    setCollapsed,
    setLocked,
} from '../src/client/layout/tree';

const stateWith = (root: LayoutNode, extra: Partial<typeof EMPTY_LAYOUT> = {}) => ({
    ...EMPTY_LAYOUT,
    root,
    recent: groupsInOrder(root).flatMap((group) => group.tabs),
    ...extra,
});

function manyGroups(count: number): LayoutNode {
    const children = Array.from({ length: count }, (_, index) => makeGroup([`s:g${index}`]));
    return { type: 'split', direction: 'row', children, weights: children.map(() => 1) };
}

describe('addSessionTab', () => {
    it('appends a new session to the target group and shows it', () => {
        const state = stateWith(makeGroup(['s:a']));
        const next = addSessionTab(state, groupsInOrder(state.root)[0]!.id, 'b');
        expect(groupsInOrder(next.root)[0]!.tabs).toEqual(['s:a', 's:b']);
        expect(groupsInOrder(next.root)[0]!.shown).toBe('s:b');
        expect(next.recent[0]).toBe('s:b');
    });

    it('activates an already open session instead of duplicating it', () => {
        const two = stateWith({
            type: 'split',
            direction: 'row',
            children: [makeGroup(['s:a']), makeGroup(['s:b'])],
            weights: [1, 1],
        });
        const next = addSessionTab(two, groupsInOrder(two.root)[1]!.id, 'a');
        expect(groupsInOrder(next.root).flatMap((group) => group.tabs)).toEqual(['s:a', 's:b']);
        expect(groupsInOrder(next.root)[0]!.shown).toBe('s:a');
    });

    it('refuses a new tab at the open-tab limit', () => {
        const tabs = Array.from({ length: MAX_OPEN_TABS }, (_, index) => `s:t${index}`);
        const state = stateWith(makeGroup(tabs));
        expect(addSessionTab(state, groupsInOrder(state.root)[0]!.id, 'extra')).toBe(state);
    });
});

describe('openSessionTab', () => {
    it('creates the first group on an empty layout', () => {
        const next = openSessionTab(EMPTY_LAYOUT, 'first');
        expect(groupsInOrder(next.root)[0]!.tabs).toEqual(['s:first']);
        expect(next.recent).toEqual(['s:first']);
    });

    it('opens in the active document group', () => {
        const state = stateWith(
            {
                type: 'split',
                direction: 'row',
                children: [makeGroup(['s:a']), makeGroup(['s:b'])],
                weights: [1, 1],
            },
            { recent: ['s:b'] }
        );
        const next = openSessionTab(state, 'c');
        expect(groupsInOrder(next.root)[1]!.tabs).toEqual(['s:b', 's:c']);
    });
});

describe('applyDropToLayout', () => {
    it('keeps edge drops restorable at the tab cap while allowing existing tabs to move', () => {
        const group = makeGroup(Array.from({ length: MAX_OPEN_TABS }, (_, i) => `s:t${i}`));
        const state = stateWith(group);
        const target = { groupId: group.id, side: 'right' } as const;
        expect(canApplyDrop(state, 's:extra', target)).toBe(false);
        expect(applyDropToLayout(state, 's:extra', target)).toBe(state);

        const moved = applyDropToLayout(state, 's:t0', target);
        expect(groupsInOrder(moved.root)).toHaveLength(2);
        expect(decodeLayoutState(JSON.parse(JSON.stringify(moved)))).toEqual(moved);
    });

    it('adds a sidebar session to the middle of a target pane', () => {
        const state = stateWith(makeGroup(['s:a']));
        const group = groupsInOrder(state.root)[0]!;
        const next = applyDropToLayout(state, 's:new', { groupId: group.id, side: 'middle' });
        expect(groupsInOrder(next.root)[0]!.tabs).toEqual(['s:a', 's:new']);
    });

    it('moves an open tab to the middle of another pane without duplicating it', () => {
        const state = stateWith({
            type: 'split',
            direction: 'row',
            children: [makeGroup(['s:a', 's:b']), makeGroup(['s:c'])],
            weights: [1, 1],
        });
        const [first, second] = groupsInOrder(state.root);
        const next = applyDropToLayout(state, 's:b', { groupId: second!.id, side: 'middle' });
        expect(groupsInOrder(next.root).map((group) => group.tabs)).toEqual([
            ['s:a'],
            ['s:c', 's:b'],
        ]);
        expect(first!.id).not.toBe(second!.id);
    });

    it('splits on an edge', () => {
        const state = stateWith(makeGroup(['s:a', 's:b']));
        const group = groupsInOrder(state.root)[0]!;
        const next = applyDropToLayout(state, 's:b', { groupId: group.id, side: 'bottom' });
        const groups = groupsInOrder(next.root);
        expect(groups).toHaveLength(2);
        expect(groups[0]!.tabs).toEqual(['s:a']);
        expect(groups[1]!.tabs).toEqual(['s:b']);
    });

    it('refuses a new pane at the pane limit', () => {
        const state = stateWith(manyGroups(MAX_GROUPS));
        const first = groupsInOrder(state.root)[0]!;
        expect(applyDropToLayout(state, 's:new', { groupId: first.id, side: 'right' })).toBe(state);
    });

    it('refuses a drop that cannot change the layout', () => {
        const state = stateWith(makeGroup(['s:a']));
        const group = groupsInOrder(state.root)[0]!;
        expect(applyDropToLayout(state, 's:a', { groupId: group.id, side: 'left' })).toBe(state);
    });
});

describe('closeTabInLayout', () => {
    it('closes an unlocked tab', () => {
        const state = stateWith(makeGroup(['s:a', 's:b']));
        const next = closeTabInLayout(state, 's:a');
        expect(groupsInOrder(next.root)[0]!.tabs).toEqual(['s:b']);
    });

    it('refuses to close a locked tab', () => {
        const state = setLocked(stateWith(makeGroup(['s:a', 's:b'])), 's:a', true);
        expect(closeTabInLayout(state, 's:a')).toBe(state);
    });
});

describe('net-aware drop admission', () => {
    it('allows moving an open tab at the tab limit and rejects an external tab', () => {
        const tabs = Array.from({ length: MAX_OPEN_TABS }, (_, index) => `s:t${index}`);
        const state = stateWith({
            type: 'split',
            direction: 'row',
            children: [makeGroup([tabs[0]!]), makeGroup(tabs.slice(1))],
            weights: [1, 1],
        });
        const target = groupsInOrder(state.root)[1]!;
        expect(canApplyDrop(state, tabs[0]!, { groupId: target.id, side: 'middle' })).toBe(true);
        expect(applyDropToLayout(state, tabs[0]!, { groupId: target.id, side: 'middle' })).not.toBe(
            state
        );
        expect(canApplyDrop(state, 's:external', { groupId: target.id, side: 'middle' })).toBe(
            false
        );
        expect(applyDropToLayout(state, 's:external', { groupId: target.id, side: 'middle' })).toBe(
            state
        );
    });

    it('allows an edge move that keeps six panes and rejects an external seventh', () => {
        const state = stateWith({
            type: 'split',
            direction: 'row',
            children: [
                makeGroup(['s:move']),
                ...Array.from({ length: MAX_GROUPS - 1 }, (_, index) =>
                    makeGroup([`s:keep${index}`])
                ),
            ],
            weights: Array.from({ length: MAX_GROUPS }, () => 1),
        });
        const groups = groupsInOrder(state.root);
        expect(canApplyDrop(state, 's:move', { groupId: groups[1]!.id, side: 'right' })).toBe(true);
        expect(canApplyDrop(state, 's:external', { groupId: groups[1]!.id, side: 'right' })).toBe(
            false
        );
    });
});

describe('reveal semantics', () => {
    it('expands a collapsed holder and clears an incompatible maximize', () => {
        const state = stateWith(
            {
                type: 'split',
                direction: 'row',
                children: [makeGroup(['s:a']), makeGroup(['s:b'])],
                weights: [1, 1],
            },
            { maximized: 'other', recent: ['s:a'] }
        );
        const collapsed = setCollapsed(state.root!, groupsInOrder(state.root)[1]!.id, true);
        const next = openSessionTab({ ...state, root: collapsed }, 'b');
        const holder = groupsInOrder(next.root).find((group) => group.tabs.includes('s:b'))!;
        expect(holder.collapsed).not.toBe(true);
        expect(next.maximized).toBeNull();
        expect(holder.shown).toBe('s:b');
    });

    it('reveals an already shown tab in a collapsed pane', () => {
        const state = stateWith(makeGroup(['s:a']), { recent: ['s:a'] });
        const collapsed = setCollapsed(state.root!, groupsInOrder(state.root)[0]!.id, true);
        const next = openSessionTab({ ...state, root: collapsed }, 'a');
        expect(groupsInOrder(next.root)[0]!.collapsed).not.toBe(true);
        expect(next).not.toBe(state);
    });
});

describe('tab strip drops', () => {
    it('inserts at the requested gap and moves between panes', () => {
        const state = stateWith({
            type: 'split',
            direction: 'row',
            children: [makeGroup(['s:a', 's:b']), makeGroup(['s:c'])],
            weights: [1, 1],
        });
        const [, right] = groupsInOrder(state.root);
        const next = applyStripDrop(state, 's:b', right!.id, 1);
        expect(groupsInOrder(next.root).map((group) => group.tabs)).toEqual([
            ['s:a'],
            ['s:c', 's:b'],
        ]);
    });

    it('reorders inside the same pane', () => {
        const state = stateWith(makeGroup(['s:a', 's:b', 's:c']));
        const group = groupsInOrder(state.root)[0]!;
        const next = applyStripDrop(state, 's:c', group.id, 0);
        expect(groupsInOrder(next.root)[0]!.tabs).toEqual(['s:c', 's:a', 's:b']);
    });

    it('allows existing moves at the tab limit and rejects an external 13th', () => {
        const tabs = Array.from({ length: MAX_OPEN_TABS }, (_, index) => `s:t${index}`);
        const state = stateWith({
            type: 'split',
            direction: 'row',
            children: [makeGroup([tabs[0]!]), makeGroup(tabs.slice(1))],
            weights: [1, 1],
        });
        const right = groupsInOrder(state.root)[1]!;
        expect(canApplyStripDrop(state, tabs[0]!, right.id)).toBe(true);
        expect(canApplyStripDrop(state, 's:external', right.id)).toBe(false);
    });
});

describe('divider collapse', () => {
    const row = () =>
        stateWith({
            type: 'split',
            direction: 'row',
            children: [makeGroup(['s:a']), makeGroup(['s:b'])],
            weights: [1, 1],
        });

    it('collapses the start pane when dragged more than 80 px past its minimum', () => {
        const state = row();
        const next = collapseByDrag(state, [], 0, 200, [400, 400], [320, 320]);
        expect(next).not.toBeNull();
        expect(groupsInOrder(next!.root)[0]!.collapsed).toBe(true);
        expect(groupsInOrder(next!.root)[1]!.collapsed).not.toBe(true);
    });

    it('clamps inside the collapse threshold instead of folding', () => {
        const state = row();
        expect(collapseByDrag(state, [], 0, 300, [400, 400], [320, 320])).toBeNull();
    });

    it('collapses the end pane when the divider is pushed too far right', () => {
        const state = row();
        const next = collapseByDrag(state, [], 0, 600, [400, 400], [320, 320]);
        expect(next).not.toBeNull();
        expect(groupsInOrder(next!.root)[1]!.collapsed).toBe(true);
    });

    it('does not collapse a split child, only a group', () => {
        const state = stateWith({
            type: 'split',
            direction: 'row',
            children: [
                {
                    type: 'split',
                    direction: 'column',
                    children: [makeGroup(['s:a']), makeGroup(['s:b'])],
                    weights: [1, 1],
                },
                makeGroup(['s:c']),
            ],
            weights: [1, 1],
        });
        expect(collapseByDrag(state, [], 0, 100, [400, 400], [320, 320])).toBeNull();
    });

    it('Enter collapses the smaller group side', () => {
        const state = row();
        const next = collapsePrimary(state, [], 0, [300, 500]);
        expect(next).not.toBeNull();
        expect(groupsInOrder(next!.root)[0]!.collapsed).toBe(true);
    });
});

describe('replaceShownSession', () => {
    it('replaces the shown tab of one group in place', () => {
        const root: LayoutNode = {
            type: 'split',
            direction: 'row',
            children: [makeGroup(['s:a', 's:x'], 'g1'), makeGroup(['s:b'], 'g2')],
            weights: [1, 1],
        };
        const state = stateWith(root, {
            recent: ['s:a', 's:x', 's:b'],
            locked: ['s:a'],
            views: { a: 'chat', b: 'trajectory' },
        });
        const next = replaceShownSession(state, 'g1', 'a', 'c');
        expect(groupsInOrder(next.root)[0]).toEqual({
            type: 'group',
            id: 'g1',
            tabs: ['s:c', 's:x'],
            shown: 's:c',
        });
        expect(groupsInOrder(next.root)[1]!.tabs).toEqual(['s:b']);
        expect(next.recent[0]).toBe('s:c');
        expect(next.recent).not.toContain('s:a');
        expect(next.locked).toEqual(['s:c']);
        expect(next.views).toEqual({ b: 'trajectory' });
        expect(decodeLayoutState(next)).not.toBeNull();
    });

    it('reveals a session already open in the same group and refuses a stale shown id', () => {
        const state = stateWith(makeGroup(['s:a', 's:c'], 'g1'));
        const revealed = replaceShownSession(state, 'g1', 'a', 'c');
        expect(groupsInOrder(revealed.root)[0]!.shown).toBe('s:c');
        expect(groupsInOrder(revealed.root)[0]!.tabs).toEqual(['s:a', 's:c']);
        expect(replaceShownSession(revealed, 'g1', 'a', 'b')).toBe(revealed);
        expect(replaceShownSession(revealed, 'g1', 'c', 'c')).toBe(revealed);
    });
});
