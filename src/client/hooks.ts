/**
 * Host-store hooks.
 *
 * The Host hands out bare observable sources (`getSnapshot`/`subscribe`); binding
 * them with `useSyncExternalStore` keeps React in charge of rendering instead of
 * copying host state into local `useState` from effects.
 */
import { useCallback, useMemo, useSyncExternalStore } from 'react';

import type {
    LocaleFace,
    RetainInfoFace,
    SessionListSnapshot,
    SessionRow,
    SessionsFace,
    SlotEntriesFace,
    WorkspaceListSnapshot,
    WorkspacesFace,
    WorkspaceView,
} from './host';

const noop = () => {};
const EMPTY_ROWS: Record<string, SessionRow> = Object.freeze({});
const EMPTY_IDS: readonly string[] = [];
const EMPTY_ITEMS: readonly WorkspaceView[] = Object.freeze([]);

function subscribeTo(
    source: { subscribe?(listener: () => void): () => void } | undefined,
    listener: () => void
): () => void {
    if (source?.subscribe === undefined) return noop;
    try {
        return source.subscribe(listener);
    } catch {
        return noop;
    }
}

/** Whether a list snapshot is authoritative enough to retain and prune from. */
export function snapshotReady(snapshot: SessionListSnapshot | undefined): boolean {
    if (snapshot === undefined) return false;
    // An explicitly empty ready snapshot is indistinguishable from a transient
    // startup pull, and treating it as authoritative wipes a restored layout.
    if (!Array.isArray(snapshot.ids) || snapshot.ids.length === 0) return false;
    return snapshot.phase === undefined || snapshot.phase === 'ready';
}

/** Host-listed session rows plus whether the catalogue can be retained from. */
export function useSessionRows(sessions: SessionsFace | undefined): {
    rows: Record<string, SessionRow>;
    ids: readonly string[];
    ready: boolean;
} {
    const list = sessions?.list;
    const subscribe = useCallback((listener: () => void) => subscribeTo(list, listener), [list]);
    const getSnapshot = useCallback((): SessionListSnapshot | undefined => {
        try {
            return list?.getSnapshot();
        } catch {
            return undefined;
        }
    }, [list]);
    const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);

    return useMemo(() => {
        if (snapshot === undefined) return { rows: EMPTY_ROWS, ids: EMPTY_IDS, ready: false };
        // `byId` also holds retained fallback rows that are not Host-listed; `ids`
        // is the membership authority, so only rows reachable through it count.
        const ids = Array.isArray(snapshot.ids) ? snapshot.ids : [];
        const byId = snapshot.byId ?? {};
        const rows: Record<string, SessionRow> = {};
        for (const id of ids) {
            const row = byId[id];
            if (row !== undefined) rows[id] = row;
        }
        // `retain` resolves ids through the manager catalogue, so a persisted
        // layout must not open panes before that catalogue has arrived.
        return { rows, ids, ready: snapshotReady(snapshot) };
    }, [snapshot]);
}

/** Workspace views (session -> workspace ownership); empty when the service is absent. */
export function useWorkspaceItems(
    workspaces: WorkspacesFace | undefined
): readonly WorkspaceView[] {
    const list = workspaces?.list;
    const subscribe = useCallback((listener: () => void) => subscribeTo(list, listener), [list]);
    const getSnapshot = useCallback((): WorkspaceListSnapshot | undefined => {
        try {
            return list?.getSnapshot();
        } catch {
            return undefined;
        }
    }, [list]);
    const snapshot = useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
    return useMemo(() => {
        const items = snapshot?.items;
        return Array.isArray(items) ? items : EMPTY_ITEMS;
    }, [snapshot]);
}

/**
 * Re-render on locale changes. The active id is the snapshot value React compares;
 * labels themselves resolve through the host's stable `t` function.
 */
export function useLocaleActive(locale: LocaleFace | undefined): string {
    const subscribe = useCallback(
        (listener: () => void) => subscribeTo(locale, listener),
        [locale]
    );
    const getSnapshot = useCallback((): string => {
        try {
            return locale?.getSnapshot().active ?? 'en';
        } catch {
            return 'en';
        }
    }, [locale]);
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Whether an optional slot has at least one registered consumer right now. */
export function useSlotOccupied(slots: SlotEntriesFace | undefined, name: string): boolean {
    const subscribe = useCallback(
        (listener: () => void) => {
            if (typeof slots?.subscribe !== 'function') return noop;
            try {
                return slots.subscribe(name, listener);
            } catch {
                return noop;
            }
        },
        [slots, name]
    );
    const getSnapshot = useCallback((): boolean => {
        if (typeof slots?.entries !== 'function') return false;
        try {
            return slots.entries(name).length > 0;
        } catch {
            return false;
        }
    }, [slots, name]);
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}

/** Re-render when the local retention counts for a session change (binding arrives). */
export function useRetentionRevision(
    sessions: SessionsFace | undefined,
    sessionId: string
): unknown {
    const subscribe = useCallback(
        (listener: () => void) =>
            subscribeTo(sessions?.retainInfo?.(sessionId) as RetainInfoFace | undefined, listener),
        [sessions, sessionId]
    );
    const getSnapshot = useCallback((): unknown => {
        try {
            return sessions?.retainInfo?.(sessionId).getSnapshot?.() ?? null;
        } catch {
            return null;
        }
    }, [sessions, sessionId]);
    return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
