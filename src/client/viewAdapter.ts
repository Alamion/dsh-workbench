/**
 * Private, isolated adapter for the host Conversation view ledger.
 *
 * The host exposes view tabs and selection only inside its session header slot,
 * which another entry declares; the factory-local `views` seat receives neither
 * the roster nor the store. This adapter reads the slot registry's private store
 * axis to find the per-session conversation store. It is deliberately tiny,
 * fully wrapped in guards, and returns null on any unexpected shape so the
 * workspace can simply hide the view row instead of breaking.
 *
 * If DSH changes this internals, only this module (and the `viewAdapter` prop)
 * needs replacing. It is not used for any host mutation other than the
 * store's own `setView` action.
 */
export interface ViewTabItem {
    id: string;
    label: string;
}

export interface ViewAdapter {
    tabs(): ViewTabItem[];
    active(sessionId: string): string | null;
    select(sessionId: string, view: string | null): boolean;
}

interface PrivateStoreRecord {
    scope?: string;
    instances?: Map<string, PrivateStoreInstance>;
}

interface PrivateStoreInstance {
    getSnapshot?: () => unknown;
    actions?: Record<string, unknown>;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
    typeof value === 'object' && value !== null;

const viewSnapshot = (instance: PrivateStoreInstance): Record<string, unknown> | null => {
    try {
        const snapshot = instance.getSnapshot?.();
        if (!isRecord(snapshot)) return null;
        if (!('view' in snapshot) || !('draft' in snapshot)) return null;
        return snapshot;
    } catch {
        return null;
    }
};

export function createViewAdapter(slots: unknown): ViewAdapter | null {
    try {
        if (!isRecord(slots)) return null;
        const entriesRaw = (slots as { entries?: (name: string) => unknown[] }).entries;
        const stores = (slots as { _stores?: unknown })._stores;
        if (typeof entriesRaw !== 'function' || !(stores instanceof Map)) return null;
        const entries = (name: string) => entriesRaw.call(slots, name);
        const axis = stores as Map<unknown, PrivateStoreRecord>;
        const find = (sessionId: string): PrivateStoreInstance | null => {
            try {
                for (const record of axis.values()) {
                    if (!isRecord(record)) continue;
                    const instances = (record as PrivateStoreRecord).instances;
                    if (instances === undefined) continue;
                    for (const [key, instance] of instances) {
                        if (!isRecord(instance)) continue;
                        if (key !== sessionId) continue;
                        if (viewSnapshot(instance as PrivateStoreInstance) === null) continue;
                        return instance as PrivateStoreInstance;
                    }
                }
            } catch {
                // Shape changed: caller hides the row.
            }
            return null;
        };

        const tabs = (): ViewTabItem[] => {
            try {
                const items: ViewTabItem[] = [];
                for (const entry of entries('conversation.view')) {
                    if (!isRecord(entry)) continue;
                    const options = entry.options;
                    if (!isRecord(options) || typeof options.id !== 'string') continue;
                    let label = options.id;
                    try {
                        const raw = options.label;
                        label =
                            typeof raw === 'function' ? String(raw()) : String(raw ?? options.id);
                    } catch {
                        // Keep the id.
                    }
                    items.push({ id: options.id, label });
                }
                return items;
            } catch {
                return [];
            }
        };

        return {
            tabs,
            active: (sessionId) => {
                const instance = find(sessionId);
                if (instance === null) return null;
                const snapshot = viewSnapshot(instance);
                return snapshot !== null && typeof snapshot.view === 'string'
                    ? snapshot.view
                    : null;
            },
            select: (sessionId, view) => {
                const instance = find(sessionId);
                if (instance === null) return false;
                const action = instance.actions?.setView;
                if (typeof action !== 'function') return false;
                try {
                    // null means the built-in Chat; the store accepts it even though
                    // its public TS surface types `view` as a string.
                    (action as (next: string | null) => void)(view);
                    return true;
                } catch {
                    return false;
                }
            },
        };
    } catch {
        return null;
    }
}
