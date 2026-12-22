/**
 * Pure layout actions shared by the workspace UI and its tests.
 *
 * Every action returns the same state object when nothing changes, so React
 * callers can rely on identity to skip a render.
 */
import { COLLAPSE_AFTER } from './geometry';
import { sessionIdOf, sessionKey, type TabKey } from './keys';
import { MAX_GROUPS, MAX_OPEN_TABS } from './limits';
import type { LayoutNode } from './tree';
import {
    activeSessionGroup,
    findGroup,
    groupOf,
    groupsInOrder,
    isLocked,
    type LayoutState,
    makeGroup,
    openKeys,
    placeTab,
    pruneLayout,
    removeTab,
    replaceShownTabKey,
    setCollapsed,
    setShown,
    setWeightsAt,
    splitGroup,
    type SplitSide,
} from './tree';

/** Where a drag would land: the middle adds a tab, an edge splits the pane. */
export interface DropTarget {
    groupId: string;
    side: 'middle' | SplitSide;
}

const recentWith = (recent: readonly TabKey[], key: TabKey): TabKey[] => [
    key,
    ...recent.filter((item) => item !== key),
];

const showsKey = (state: LayoutState, key: TabKey): boolean =>
    state.root !== null && groupOf(state.root, key)?.shown === key && state.recent[0] === key;

/** The pane that currently owns a session tab, if any. */
export const holderGroupId = (state: LayoutState, sessionId: string): string | undefined =>
    groupOf(state.root, sessionKey(sessionId))?.id;

/**
 * Reveal an existing tab: expand its pane, clear an incompatible maximize and
 * make it the shown/recent tab. Keeps the requested tab visible even when it was
 * already the shown tab of a collapsed pane.
 */
function revealHolder(state: LayoutState, groupId: string, key: TabKey): LayoutState {
    const group = findGroup(state.root, groupId);
    if (group === undefined) return state;
    let root = state.root;
    if (group.collapsed === true) root = setCollapsed(root, group.id, false);
    root = setShown(root, group.id, key);
    const maximized =
        state.maximized !== null && state.maximized !== group.id ? null : state.maximized;
    const same =
        root === state.root &&
        state.maximized === maximized &&
        state.recent[0] === key &&
        group.shown === key;
    if (same) return state;
    return { ...state, root, maximized, recent: recentWith(state.recent, key) };
}

/** The layout with a session's tab shown in `groupId`; limits reject new tabs. */
export function addSessionTab(state: LayoutState, groupId: string, sessionId: string): LayoutState {
    const key = sessionKey(sessionId);
    if (findGroup(state.root, groupId) === undefined) return state;
    const existing = state.root === null ? undefined : groupOf(state.root, key);
    if (existing !== undefined) return revealHolder(state, existing.id, key);
    if (openKeys(state).length >= MAX_OPEN_TABS) return state;
    const root = placeTab(state.root, key, groupId);
    if (root === state.root) return state;
    return { ...state, root, recent: recentWith(state.recent, key), maximized: null };
}

/** The layout with a session revealed in the active group (or opened there). */
export function openSessionTab(state: LayoutState, sessionId: string): LayoutState {
    const key = sessionKey(sessionId);
    if (state.root === null) return { ...state, root: makeGroup([key]), recent: [key] };
    const holder = groupOf(state.root, key);
    if (holder !== undefined) return revealHolder(state, holder.id, key);
    if (openKeys(state).length >= MAX_OPEN_TABS) return state;
    const target = activeSessionGroup(state) ?? groupsInOrder(state.root)[0];
    if (target === undefined) return state;
    const root = placeTab(state.root, key, target.id);
    if (root === state.root) return state;
    return { ...state, root, recent: recentWith(state.recent, key), maximized: null };
}

/** Whether a drop would change the layout without breaking the tab/pane limits. */
export function canApplyDrop(state: LayoutState, key: TabKey, target: DropTarget): boolean {
    const group = findGroup(state.root, target.groupId);
    if (group === undefined) return false;
    if (groupOf(state.root, key) === undefined && openKeys(state).length >= MAX_OPEN_TABS)
        return false;
    if (target.side === 'middle') return true;
    if (group.tabs.length === 1 && group.tabs[0] === key) return false;
    const root = splitGroup(state.root, group.id, target.side, key);
    return root !== state.root && root !== null && groupsInOrder(root).length <= MAX_GROUPS;
}

/** Whether a tab may be inserted into a pane's strip (existing moves never count as adds). */
export function canApplyStripDrop(state: LayoutState, key: TabKey, groupId: string): boolean {
    if (findGroup(state.root, groupId) === undefined) return false;
    const open = state.root !== null && groupOf(state.root, key) !== undefined;
    return open || openKeys(state).length < MAX_OPEN_TABS;
}

/** Insert or move a tab at a tab-strip gap. */
export function applyStripDrop(
    state: LayoutState,
    key: TabKey,
    groupId: string,
    gap: number
): LayoutState {
    if (!canApplyStripDrop(state, key, groupId)) return state;
    const root = placeTab(state.root, key, groupId, gap);
    if (root === state.root) return state;
    return { ...state, root, recent: recentWith(state.recent, key), maximized: null };
}

/** Apply one tab/session drop; admission is net-aware (moves do not count as adds). */
export function applyDropToLayout(
    state: LayoutState,
    key: TabKey,
    target: DropTarget
): LayoutState {
    const group = findGroup(state.root, target.groupId);
    if (group === undefined) return state;
    if (target.side === 'middle') {
        if (group.tabs.includes(key)) return revealHolder(state, group.id, key);
        const open = state.root !== null && groupOf(state.root, key) !== undefined;
        if (!open && openKeys(state).length >= MAX_OPEN_TABS) return state;
        const root = placeTab(state.root, key, group.id);
        if (root === state.root) return state;
        return { ...state, root, recent: recentWith(state.recent, key), maximized: null };
    }
    if (!canApplyDrop(state, key, target)) return state;
    const root = splitGroup(state.root, group.id, target.side, key);
    if (root === state.root || root === null) return state;
    return { ...state, root, recent: recentWith(state.recent, key), maximized: null };
}

/** Close a tab unless it is locked. */
export function closeTabInLayout(state: LayoutState, key: TabKey): LayoutState {
    if (isLocked(state, key)) return state;
    const id = sessionIdOf(key);
    if (id !== null) return pruneLayout(state, new Set([id]));
    const root = removeTab(state.root, key);
    return root === state.root ? state : { ...state, root };
}

/** Show a tab in its own pane; returns the same state when it already is. */
export function activateTab(state: LayoutState, groupId: string, key: TabKey): LayoutState {
    if (showsKey(state, key)) return state;
    const group = findGroup(state.root, groupId);
    if (group === undefined || !group.tabs.includes(key)) return state;
    return {
        ...state,
        root: setShown(state.root, group.id, key),
        recent: recentWith(state.recent, key),
    };
}

/**
 * Replace the shown session of a pane with another session, keeping the tab in
 * place. Refuses when the pane no longer shows `fromSessionId`; an already open
 * `toSessionId` in the same pane is simply revealed.
 */
export function replaceShownSession(
    state: LayoutState,
    groupId: string,
    fromSessionId: string,
    toSessionId: string
): LayoutState {
    const from = sessionKey(fromSessionId);
    const to = sessionKey(toSessionId);
    if (from === to) return state;
    const group = findGroup(state.root, groupId);
    if (group === undefined || group.shown !== from) return state;
    if (group.tabs.includes(to)) return activateTab(state, groupId, to);
    const root = replaceShownTabKey(state.root, groupId, from, to);
    if (root === state.root) return state;
    const views = Object.fromEntries(
        Object.entries(state.views).filter(([id]) => id !== fromSessionId)
    );
    return {
        ...state,
        root,
        recent: [to, ...state.recent.filter((key) => key !== from && key !== to)],
        locked: state.locked.map((key) => (key === from ? to : key)),
        views,
    };
}

/** Split the shown tab of a pane, respecting the pane limit. */
export function splitShownTab(state: LayoutState, groupId: string, side: SplitSide): LayoutState {
    const group = findGroup(state.root, groupId);
    if (group === undefined || group.tabs.length < 2) return state;
    if (groupsInOrder(state.root).length >= MAX_GROUPS) return state;
    const root = splitGroup(state.root, group.id, side, group.shown);
    if (root === state.root || root === null) return state;
    // The new pane must be visible right away, even when the source pane held the
    // whole area.
    return { ...state, root, maximized: null };
}

/** Toggle a pane's full-area state. */
export function toggleMaximize(state: LayoutState, groupId: string): LayoutState {
    if (groupsInOrder(state.root).length < 2) return state;
    if (state.maximized === groupId) return { ...state, maximized: null };
    const root = setCollapsed(state.root, groupId, false);
    return { ...state, root, maximized: groupId };
}

/** Collapse or expand a pane; clear maximize when its pane folds away. */
export function toggleCollapse(state: LayoutState, groupId: string): LayoutState {
    const group = findGroup(state.root, groupId);
    if (group === undefined) return state;
    const collapsed = group.collapsed !== true;
    const root = setCollapsed(state.root, groupId, collapsed);
    if (root === state.root) return state;
    return {
        ...state,
        root,
        maximized: collapsed && state.maximized === groupId ? null : state.maximized,
    };
}

/** Replace the weights of one split (divider commit). */
export function setSplitWeights(
    state: LayoutState,
    path: readonly number[],
    weights: readonly number[]
): LayoutState {
    const root = setWeightsAt(state.root, path, weights);
    return root === state.root ? state : { ...state, root };
}

/** Child node at a split path + index (undefined when the path is stale). */
function childAtPath(
    root: LayoutState['root'],
    path: readonly number[],
    index: number
): LayoutNode | undefined {
    let node = root;
    for (const step of path) {
        if (node === null || node.type !== 'split') return undefined;
        node = node.children[step] ?? null;
    }
    return node !== null && node.type === 'split' ? node.children[index] : undefined;
}

/** Collapse one side of a divider when that side is a group. */
export function collapseDividerSide(
    state: LayoutState,
    path: readonly number[],
    index: number,
    side: 'start' | 'end'
): LayoutState | null {
    const child = childAtPath(state.root, path, index + (side === 'end' ? 1 : 0));
    if (child === undefined || child.type !== 'group' || child.collapsed === true) return null;
    const root = setCollapsed(state.root, child.id, true);
    return root === state.root ? null : { ...state, root };
}

/**
 * The fold a drag ending at `raw` asks for: a pane whose edge is pushed more than
 * `COLLAPSE_AFTER` past its minimum collapses on release. Null means clamp only.
 */
export function collapseByDrag(
    state: LayoutState,
    path: readonly number[],
    index: number,
    raw: number,
    sizes: readonly number[],
    mins: readonly number[]
): LayoutState | null {
    const pair = (sizes[index] ?? 0) + (sizes[index + 1] ?? 0);
    const startMin = mins[index] ?? 0;
    const endMin = mins[index + 1] ?? 0;
    if (raw < startMin - COLLAPSE_AFTER) {
        return collapseDividerSide(state, path, index, 'start');
    }
    if (raw > pair - endMin + COLLAPSE_AFTER) {
        return collapseDividerSide(state, path, index, 'end');
    }
    return null;
}

/** Enter on a focused divider collapses the smaller/group side, as ttgamer does. */
export function collapsePrimary(
    state: LayoutState,
    path: readonly number[],
    index: number,
    sizes: readonly number[]
): LayoutState | null {
    const start = childAtPath(state.root, path, index);
    const end = childAtPath(state.root, path, index + 1);
    const startGroup = start?.type === 'group' && start.collapsed !== true;
    const endGroup = end?.type === 'group' && end.collapsed !== true;
    if (!startGroup && !endGroup) return null;
    const side =
        endGroup && (!startGroup || (sizes[index + 1] ?? 0) < (sizes[index] ?? 0))
            ? 'end'
            : 'start';
    return collapseDividerSide(state, path, index, side);
}
