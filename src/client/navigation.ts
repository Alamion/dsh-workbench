import {
    type Dispatch,
    type SetStateAction,
    useCallback,
    useEffect,
    useLayoutEffect,
    useReducer,
    useRef,
    useSyncExternalStore,
} from 'react';

import type { SidebarRightFace, UiWorkspaceFace } from './host';
import { openSessionTab } from './layout/actions';
import { sessionIdOf, type TabKey } from './layout/keys';
import type { LayoutState } from './layout/tree';

/** rc.5 re-retains the main conversation even when opening the same id. */
export function selectSession(host: UiWorkspaceFace | undefined, id: string | null): void {
    if (!id || !host?.openSession) return;
    if (host.selection?.getSnapshot().sessionId !== id) host.openSession(id);
}

/** Only consume a selection reported for an explicit sidebar gesture, never a startup echo. */
export function useHostSelection(
    host: UiWorkspaceFace | undefined,
    ready: boolean,
    shown: TabKey | undefined,
    setState: Dispatch<SetStateAction<LayoutState>>,
    onUnhandledSelection?: (sessionId: string) => void
): void {
    const source = host?.selection;
    // Close, drag, picker and shortcuts all commit through the same layout.
    // Do not navigate on mount: the host may still be restoring its catalogue.
    const previous = useRef(shown);
    useLayoutEffect(() => {
        const changed = previous.current !== shown;
        previous.current = shown;
        if (changed && ready && shown) selectSession(host, sessionIdOf(shown));
    }, [host, ready, shown]);
    useEffect(() => {
        if (!source?.subscribe || !ready) return;
        let intent: string | null = null;
        let versionCard: Element | null = null;
        const reset = () => {
            intent = null;
            versionCard = null;
        };
        // Message Edit captures the pointer on its graph, then navigates on
        // release unless the card was dragged. The click target is the graph.
        const release = () => {
            const picked = versionCard && !versionCard.hasAttribute('data-dragging');
            reset();
            if (picked) intent = 'host';
        };
        const arm = (event: Event) => {
            if (
                event.type === 'click' &&
                event.target instanceof Element &&
                event.target.matches('.wb-pane .mtx-graph')
            )
                return;
            reset();
            if (event instanceof KeyboardEvent && !['Enter', ' '].includes(event.key)) return;
            if (event instanceof MouseEvent && event.button !== 0) return;
            if (!(event.target instanceof Element)) return;
            const target = event.target;
            if (target.closest('.wb-pane')) {
                if (event.type === 'pointerdown') {
                    versionCard = target.closest('.mtx-graph .mtx-card:not([data-deleted])');
                }
                if (
                    (event instanceof KeyboardEvent &&
                        event.key === 'Enter' &&
                        (event.ctrlKey || event.metaKey) &&
                        target.matches('.mtx-editor .mtx-textarea')) ||
                    target.closest(
                        '.mtx-row .mtx-btn[data-primary], .mtx-row [data-act="retry"], .mtx-ring button'
                    )
                ) {
                    intent = 'host';
                    return;
                }
            }
            const row = event.target.closest<HTMLElement>('[data-row-key]')?.dataset.rowKey;
            if (row?.startsWith('session:') || row?.startsWith('workspace:')) {
                intent = row;
                return;
            }
            // Explicit host controls that create or select a session (the brand
            // shortcut, the sidebar New Session button, a workspace-picker dialog
            // confirmation, and other host buttons) use stable slot/DOM seams,
            // never generated class names or localized copy. Workbench's own
            // controls and portals are excluded.
            const button = event.target.closest<HTMLElement>(
                'button, [role="button"], [role="menuitem"], [role="option"]'
            );
            if (button === null) return;
            if (button.closest('.wb-root, .wb-menu') !== null) return;
            if (button.closest('[data-copy-version]') !== null) return;
            if (button.closest('[data-sidebar-opener]') !== null) return;
            if (
                button.querySelector(
                    '[data-slot="sidebar.brand.mark"], [data-slot="sidebar.brand.name"]'
                ) !== null ||
                button.closest(
                    '[data-slot="sidebar.session.action"], [data-slot-children="sidebar.session.action"], [data-slot="shell.leading"]'
                ) !== null ||
                button.closest('[role="dialog"]') !== null
            ) {
                intent = 'host';
            }
        };
        const unsubscribe = source.subscribe(() => {
            const id = source.getSnapshot().sessionId;
            if (!intent) {
                if (typeof id === 'string' && id !== '') onUnhandledSelection?.(id);
                return;
            }
            const expected = intent;
            reset();
            if (!id) return;
            if (expected === 'host' || expected.startsWith('workspace:')) {
                setState((previous) => openSessionTab(previous, id));
                return;
            }
            if (expected === `session:${id}`) {
                setState((previous) => openSessionTab(previous, id));
            }
        });
        const cancel = ['dragstart', 'pointercancel'] as const;
        document.addEventListener('pointerup', release, true);
        // Keyboard activation keeps its intent through the follow-up click and
        // async host navigation; the next gesture or blur resets it.
        document.addEventListener('pointerdown', arm, true);
        document.addEventListener('click', arm, true);
        document.addEventListener('keydown', arm, true);
        for (const name of cancel) document.addEventListener(name, reset, true);
        window.addEventListener('blur', reset);
        return () => {
            document.removeEventListener('pointerup', release, true);
            document.removeEventListener('pointerdown', arm, true);
            document.removeEventListener('click', arm, true);
            document.removeEventListener('keydown', arm, true);
            for (const name of cancel) document.removeEventListener(name, reset, true);
            window.removeEventListener('blur', reset);
            unsubscribe();
        };
    }, [source, ready, setState, onUnhandledSelection]);
}

/** DSH autofocuses its editor on mount. Only keyboard navigation owns this focus
 * correction; a new pointer/key action must always win, even on a slow mount. */
export function useTabFocus() {
    const target = useRef<HTMLElement | null>(null);
    useEffect(() => {
        const cancel = () => {
            target.current = null;
        };
        const correct = (event: FocusEvent) => {
            const tab = target.current;
            if (!tab || event.target === tab) return;
            const preset = tab.closest('.wb-presets');
            const editor = event.target;
            if (
                !(editor instanceof HTMLElement) ||
                !editor.matches('[contenteditable="true"],textarea') ||
                !tab.closest(preset ? '.wb-root' : '.wb-pane')?.contains(editor)
            ) {
                cancel();
                return;
            }
            queueMicrotask(() => {
                if (
                    target.current === tab &&
                    tab.isConnected &&
                    document.activeElement === editor &&
                    (preset || tab.getAttribute('aria-selected') === 'true')
                ) {
                    tab.focus({ preventScroll: true });
                }
            });
        };
        document.addEventListener('focusin', correct, true);
        document.addEventListener('pointerdown', cancel, true);
        document.addEventListener('keydown', cancel, true);
        window.addEventListener('blur', cancel);
        return () => {
            cancel();
            document.removeEventListener('focusin', correct, true);
            document.removeEventListener('pointerdown', cancel, true);
            document.removeEventListener('keydown', cancel, true);
            window.removeEventListener('blur', cancel);
        };
    }, []);
    const focusControl = useCallback((element: HTMLElement | null) => {
        target.current = element;
        element?.focus({ preventScroll: true });
    }, []);
    const focusTab = useCallback(
        (groupId: string, key: TabKey) => {
            focusControl(document.getElementById(`wb-tab-${groupId}-${key}`));
        },
        [focusControl]
    );
    return { focusControl, focusTab };
}

/** mounted notifies on session switches, not on expansion within one session. */
export function useDock(sidebar: SidebarRightFace | undefined) {
    const subscribe = useCallback(
        (notify: () => void) => sidebar?.mounted?.subscribe?.(notify) ?? (() => {}),
        [sidebar]
    );
    const read = useCallback(() => sidebar?.isExpanded?.() ?? false, [sidebar]);
    const dockOpen = useSyncExternalStore(subscribe, read, read);
    const [, refresh] = useReducer((n: number) => n + 1, 0);
    const toggleDock = useCallback(() => {
        sidebar?.toggleExpanded?.();
        refresh();
    }, [sidebar]);
    return { dockOpen, toggleDock };
}
