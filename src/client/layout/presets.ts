import { type SetStateAction, useCallback, useState } from 'react';

import { openSessionTab } from './actions';
import { loadLayout } from './store';
import {
    EMPTY_LAYOUT,
    focusedGroup,
    groupsInOrder,
    type LayoutNode,
    type LayoutState,
    makeGroup,
    openKeys,
    type SplitNode,
} from './tree';

export const modes = [1, 2, 4, 6] as const;
type Mode = (typeof modes)[number];
const split = (direction: SplitNode['direction'], children: LayoutNode[]): SplitNode => ({
    type: 'split',
    direction,
    children,
    weights: children.map(() => 1),
});

export function preset(node: LayoutNode | null): number | null {
    if (!node) return null;
    if (node.type === 'group') return node.collapsed ? null : 1;
    if (node.weights.some((w) => Math.abs(w - node.weights[0]!) > 0.02)) return null;
    if (node.direction === 'row')
        return node.children.every((child) => preset(child) === 1) ? node.children.length : null;
    const width = preset(node.children[0] ?? null);
    return node.children.length === 2 &&
        (width === 2 || width === 3) &&
        preset(node.children[1] ?? null) === width
        ? width * 2
        : null;
}

/** Reuse group identities where possible so unchanged conversations stay mounted. */
export function arrange(layout: LayoutState, count: Mode): LayoutState {
    const keys = openKeys(layout);
    if (
        count > keys.length ||
        layout.floating.length ||
        (!layout.maximized && preset(layout.root) === count)
    )
        return layout;
    const active = focusedGroup(layout)?.shown;
    const old = groupsInOrder(layout.root);
    const groups = Array.from({ length: count }, (_, i) => {
        const group = makeGroup(
            keys.filter((_, index) => index % count === i),
            old[i]?.id
        );
        if (active && group.tabs.includes(active)) group.shown = active;
        return group;
    });
    const root =
        count === 1
            ? groups[0]!
            : count === 2
              ? split('row', groups)
              : split('column', [
                    split('row', groups.slice(0, count / 2)),
                    split('row', groups.slice(count / 2)),
                ]);
    return { ...layout, root, maximized: null };
}

const shape = (state: LayoutState) =>
    JSON.stringify([state.root, state.maximized], (key, value) =>
        key === 'shown' ? undefined : value
    );
const limit = 20;
export function useLayoutHistory(initialSessionId?: string) {
    const [{ state, past }, commit] = useState(() => {
        const saved = loadLayout() ?? EMPTY_LAYOUT;
        return {
            state: initialSessionId ? openSessionTab(saved, initialSessionId) : saved,
            past: [] as LayoutState[],
        };
    });
    const update = useCallback((action: SetStateAction<LayoutState>) => {
        commit((prev) => {
            const state = typeof action === 'function' ? action(prev.state) : action;
            if (state === prev.state) return prev;
            if (state.root === prev.state.root && state.maximized === prev.state.maximized)
                return { ...prev, state };
            const keys = openKeys(state);
            const old = openKeys(prev.state);
            // Never undo catalogue removal, opening or closing a session.
            if (keys.length !== old.length || old.some((key) => !keys.includes(key)))
                return { state, past: [] };
            return {
                state,
                past:
                    shape(state) === shape(prev.state)
                        ? prev.past
                        : [...prev.past.slice(1 - limit), prev.state],
            };
        });
    }, []);
    const undo = useCallback(
        () =>
            commit((prev) => {
                const last = prev.past.at(-1);
                if (!last) return prev;
                return {
                    state: {
                        ...prev.state,
                        root: last.root,
                        recent: last.recent,
                        maximized: last.maximized,
                    },
                    past: prev.past.slice(0, -1),
                };
            }),
        []
    );
    return [state, update, undo, past.length > 0] as const;
}
