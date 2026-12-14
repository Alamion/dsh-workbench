import { type Dispatch, type SetStateAction, useEffect, useRef } from 'react';

import { sessionIdOf } from './layout/keys';
import { saveLayout } from './layout/store';
import { type LayoutState, openKeys, pruneLayout } from './layout/tree';

interface Lifecycle {
    ids: readonly string[];
    ready: boolean;
    state: LayoutState;
    setState: Dispatch<SetStateAction<LayoutState>>;
}

/** Reuse the rendered catalogue. A newly created tab can precede its first listing. */
export function useLayoutLifecycle({ ids, ready, state, setState }: Lifecycle): void {
    const previous = useRef<readonly string[] | null>(null);
    const restored = useRef(state);
    useEffect(() => {
        saveLayout(state);
    }, [state]);

    useEffect(() => {
        if (!ready) return;
        const current = new Set(ids);
        const candidates = previous.current ?? openKeys(restored.current).map(sessionIdOf);
        previous.current = ids;
        const gone = new Set<string>();
        for (const id of candidates) {
            if (id !== null && !current.has(id)) gone.add(id);
        }
        if (gone.size > 0) setState((layout) => pruneLayout(layout, gone));
    }, [ids, ready, setState]);
}
