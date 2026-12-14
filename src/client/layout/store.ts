/**
 * Persistence and seed helpers for the pane layout.
 *
 * The stored shape is versioned and decoded before use: a malformed or oversized
 * blob is ignored instead of reaching the tree traversal, where it could throw
 * outside any pane error boundary. Browser localStorage is the persistence unit
 * until the host-side storage adapter lands.
 */
import type { TabKey } from './keys';
import { MAX_GROUPS, MAX_OPEN_TABS } from './limits';
import { EMPTY_LAYOUT, type GroupNode, type LayoutNode, type LayoutState, normalize } from './tree';

export const LAYOUT_STORAGE_KEY = 'dsh-workbench:layout:v1';

const MAX_DEPTH = 16;

interface StoredLayout {
    version: 1;
    state: unknown;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null && !Array.isArray(value);

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0;

const isTabKey = (value: unknown): value is TabKey =>
    typeof value === 'string' && value.startsWith('s:') && value.length > 2;

const fail = (reason: string): never => {
    throw new Error(`layout: ${reason}`);
};

interface DecodedTree {
    root: LayoutNode | null;
    groupIds: Set<string>;
    tabKeys: Set<string>;
}

function decodeNode(
    raw: unknown,
    depth: number,
    groupIds: Set<string>,
    tabKeys: Set<string>,
    tabs: TabKey[]
): LayoutNode {
    if (depth > MAX_DEPTH) return fail('tree is too deep') as never;
    if (!isRecord(raw)) return fail('node is not an object') as never;
    if (raw.type === 'group') {
        const id = isText(raw.id) ? raw.id : fail('group id')!;
        if (groupIds.has(id)) return fail(`duplicate group id ${id}`) as never;
        groupIds.add(id);
        if (!Array.isArray(raw.tabs) || raw.tabs.length === 0) {
            return fail(`group ${id} has no tabs`) as never;
        }
        const own: TabKey[] = [];
        for (const tab of raw.tabs) {
            const key = isTabKey(tab) ? tab : fail(`group ${id} has a bad tab key`)!;
            if (tabKeys.has(key)) return fail(`duplicate tab ${key}`) as never;
            tabKeys.add(key);
            tabs.push(key);
            own.push(key);
        }
        const shown = isTabKey(raw.shown) && own.includes(raw.shown) ? raw.shown : own[0]!;
        const group: GroupNode = { type: 'group', id, tabs: own, shown };
        if (raw.collapsed === true) group.collapsed = true;
        return group;
    }
    if (raw.type === 'split') {
        if (raw.direction !== 'row' && raw.direction !== 'column') {
            return fail('split direction') as never;
        }
        if (!Array.isArray(raw.children) || raw.children.length < 2) {
            return fail('split children') as never;
        }
        if (!Array.isArray(raw.weights) || raw.weights.length !== raw.children.length) {
            return fail('split weights') as never;
        }
        const weights = raw.weights.map((weight) =>
            typeof weight === 'number' && Number.isFinite(weight) && weight > 0
                ? weight
                : fail('split weight')!
        );
        if (groupIds.size + raw.children.length > MAX_GROUPS) {
            return fail('too many panes') as never;
        }
        const children = raw.children.map((child) =>
            decodeNode(child, depth + 1, groupIds, tabKeys, tabs)
        );
        return { type: 'split', direction: raw.direction, children, weights };
    }
    return fail('node type') as never;
}

function decodeRoot(state: Record<string, unknown>): DecodedTree {
    const groupIds = new Set<string>();
    const tabKeys = new Set<string>();
    const tabs: TabKey[] = [];
    if (state.root === null) return { root: null, groupIds, tabKeys };
    if (!isRecord(state.root)) {
        fail('root is missing');
    }
    const root = decodeNode(state.root, 0, groupIds, tabKeys, tabs);
    if (tabs.length > MAX_OPEN_TABS) fail('too many tabs');
    if (groupIds.size > MAX_GROUPS) fail('too many panes');
    return { root: normalize(root), groupIds, tabKeys };
}

function decodeStrings(value: unknown, predicate: (item: unknown) => boolean): string[] {
    if (!Array.isArray(value)) return [];
    const seen = new Set<string>();
    const result: string[] = [];
    for (const item of value) {
        if (!predicate(item) || seen.has(item)) continue;
        seen.add(item);
        result.push(item);
    }
    return result;
}

function decodeViews(value: unknown, sessionIds: ReadonlySet<string>): Record<string, string> {
    if (!isRecord(value)) return {};
    const views: Record<string, string> = {};
    for (const [id, view] of Object.entries(value)) {
        if (sessionIds.has(id) && typeof view === 'string' && view.length > 0) views[id] = view;
    }
    return views;
}

/** Decode one versioned state object; null means the blob must not be used. */
export function decodeLayoutState(state: unknown): LayoutState | null {
    if (!isRecord(state)) return null;
    try {
        const decoded = decodeRoot(state);
        if (decoded.root === null) return { ...EMPTY_LAYOUT };
        const sessionIds = new Set(
            [...decoded.tabKeys].flatMap((key) => (isTabKey(key) ? [key.slice(2)] : []))
        );
        const groupIds = new Set(decoded.groupIds);
        const recent = decodeStrings(state.recent, (item) => decoded.tabKeys.has(item as TabKey));
        const locked = decodeStrings(state.locked, (item) => decoded.tabKeys.has(item as TabKey));
        const maximized =
            typeof state.maximized === 'string' && groupIds.has(state.maximized)
                ? state.maximized
                : null;
        return {
            ...EMPTY_LAYOUT,
            root: decoded.root,
            recent,
            locked,
            maximized,
            views: decodeViews(state.views, sessionIds),
        };
    } catch {
        return null;
    }
}

/** The layout from local storage, or null when absent/unreadable. */
export function loadLayout(): LayoutState | null {
    try {
        const raw = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
        if (raw === null) return null;
        const parsed: unknown = JSON.parse(raw);
        if (!isRecord(parsed) || parsed.version !== 1) return null;
        return decodeLayoutState(parsed.state);
    } catch {
        return null;
    }
}

export function saveLayout(state: LayoutState): void {
    try {
        const payload: StoredLayout = { version: 1, state };
        window.localStorage.setItem(LAYOUT_STORAGE_KEY, JSON.stringify(payload));
    } catch {
        // Persistence is best-effort.
    }
}
