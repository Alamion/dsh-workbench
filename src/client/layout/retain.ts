/**
 * Reference-counted session retention with a short release grace window.
 *
 * A pane that is moved between groups unmounts before it mounts again, and the
 * controller drops a scope as soon as its reference count reaches zero. Dropping
 * and immediately re-materializing the scope loses the already-opened history, so
 * panes show an empty transcript after a split. The timer keeps the scope alive
 * across that gesture without leaking it once the tab is really closed.
 */
import type { RetainHandle, SessionsFace } from '../host';

const RETAIN_SOURCE = 'dsh-workbench';
const RELEASE_GRACE_MS = 500;

interface Retained {
    count: number;
    handle: RetainHandle | null;
    timer: ReturnType<typeof setTimeout> | null;
}

// Keyed by the service identity: a replaced host service must not inherit the
// previous service's reference during the grace window.
const retained = new WeakMap<SessionsFace, Map<string, Retained>>();

function retainedFor(sessions: SessionsFace): Map<string, Retained> {
    let entries = retained.get(sessions);
    if (entries === undefined) {
        entries = new Map();
        retained.set(sessions, entries);
    }
    return entries;
}

function retainKey(sessionId: string): string {
    return `${RETAIN_SOURCE}::${sessionId}`;
}

function openReference(sessions: SessionsFace, sessionId: string): RetainHandle {
    const retain = sessions.retain;
    if (retain === undefined) throw new Error('sessions.retain is not available');
    try {
        // `facets` is read by the controller although it is outside the public option
        // type: without it a pane opens without the conversation facet. The call keeps
        // its receiver: the controller reads `this` and an extracted method throws.
        return retain.call(sessions, sessionId, {
            source: RETAIN_SOURCE,
            facets: { conversation: true },
        });
    } catch {
        return retain.call(sessions, sessionId, { source: RETAIN_SOURCE });
    }
}

/** Hold one reference; the returned function releases it after the grace window. */
export function acquireSession(sessions: SessionsFace, sessionId: string): () => void {
    const key = retainKey(sessionId);
    const entries = retainedFor(sessions);
    let entry = entries.get(key);
    if (entry === undefined) {
        entry = { count: 0, handle: null, timer: null };
        entries.set(key, entry);
    }
    if (entry.timer !== null) {
        clearTimeout(entry.timer);
        entry.timer = null;
    }
    entry.count += 1;
    if (entry.handle === null) {
        try {
            entry.handle = openReference(sessions, sessionId);
        } catch (error) {
            entry.count -= 1;
            if (entry.count <= 0) entries.delete(key);
            throw error;
        }
    }
    // A rejected open must not surface as an unhandled rejection; the pane keeps
    // its placeholder and the retention source reports the failure.
    void entry.handle.ready?.catch(() => {});
    const owned = entry;
    let released = false;
    return () => {
        if (released) return;
        released = true;
        owned.count -= 1;
        if (owned.count > 0) return;
        if (owned.timer !== null) clearTimeout(owned.timer);
        owned.timer = setTimeout(() => {
            owned.timer = null;
            if (owned.count > 0 || entries.get(key) !== owned) return;
            entries.delete(key);
            try {
                owned.handle?.release?.();
            } catch {
                // Best effort.
            }
        }, RELEASE_GRACE_MS);
    };
}

/** Drop one session immediately (used when the host reports it unknown). */
export function forgetSession(sessions: SessionsFace, sessionId: string): void {
    const key = retainKey(sessionId);
    const entries = retained.get(sessions);
    const entry = entries?.get(key);
    if (entries === undefined || entry === undefined) return;
    if (entry.timer !== null) clearTimeout(entry.timer);
    entry.timer = null;
    entry.count = 0;
    entries.delete(key);
    try {
        entry.handle?.release?.();
    } catch {
        // Best effort.
    }
}
