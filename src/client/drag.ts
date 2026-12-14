/**
 * Drag controller for tabs and host sidebar sessions.
 *
 * It owns the gesture state machine (pointer identity, threshold, cancellation,
 * hit-testing, hover target) and delegates every layout change to the pure
 * actions. Presentation only renders the returned hover/tab-drag state.
 */
import {
    type Dispatch,
    type RefObject,
    type SetStateAction,
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';

import {
    applyDropToLayout,
    applyStripDrop,
    canApplyDrop,
    canApplyStripDrop,
} from './layout/actions';
import { edgeAt, gapAt } from './layout/dropTargets';
import { sessionKey, type TabKey } from './layout/keys';
import type { LayoutState, SplitSide } from './layout/tree';

export type DropSide = 'middle' | SplitSide;

export type HoverTarget =
    | {
          kind: 'strip';
          groupId: string;
          key: TabKey;
          gap: number;
          /** Insertion line in canvas coordinates. */
          left: number;
          top: number;
          height: number;
      }
    | {
          kind: 'body';
          groupId: string;
          side: DropSide;
          key: TabKey;
      };

export interface TabDrag {
    key: TabKey;
    groupId: string;
    x: number;
    y: number;
    pointerId: number;
    active: boolean;
}

interface Options {
    state: LayoutState;
    setState: Dispatch<SetStateAction<LayoutState>>;
    areaRef: RefObject<HTMLDivElement | null>;
    setNarrowId: (groupId: string) => void;
    isLockedTab: (key: TabKey) => boolean;
}

export function useWorkspaceDrag({ state, setState, areaRef, setNarrowId, isLockedTab }: Options) {
    const [tabDrag, setTabDrag] = useState<TabDrag | null>(null);
    const tabDragRef = useRef<TabDrag | null>(null);
    const [hover, setHover] = useState<HoverTarget | null>(null);
    const hoverRef = useRef<HoverTarget | null>(null);
    const sidebarDragRef = useRef<{ id: string } | null>(null);
    const stateRef = useRef(state);
    const suppressClickRef = useRef(false);

    useEffect(() => {
        stateRef.current = state;
    }, [state]);

    const suppressClick = useCallback(() => {
        const value = suppressClickRef.current;
        if (value) suppressClickRef.current = false;
        return value;
    }, []);

    const setHoverState = useCallback((next: HoverTarget | null) => {
        const current = hoverRef.current;
        if (
            current === next ||
            (current !== null &&
                next !== null &&
                current.groupId === next.groupId &&
                current.key === next.key &&
                (current.kind === 'strip' && next.kind === 'strip'
                    ? current.gap === next.gap
                    : current.kind === 'body' &&
                      next.kind === 'body' &&
                      current.side === next.side))
        ) {
            return;
        }
        hoverRef.current = next;
        setHover(next);
    }, []);

    const hoverAt = useCallback(
        (
            x: number,
            y: number,
            key: TabKey,
            body: 'center' | 'edges' | 'none'
        ): HoverTarget | null => {
            const element = document.elementFromPoint(x, y) as HTMLElement | null;
            const pane = element?.closest?.('.wb-pane') as HTMLElement | null;
            if (pane === null || pane === undefined) return null;
            const groupId = pane.getAttribute('data-group');
            if (groupId === null || groupId === '') return null;

            // The whole tab bar counts: right of the last tab always appends.
            const strip = element?.closest?.('.wb-tabs') as HTMLElement | null;
            if (strip !== null && pane.contains(strip)) {
                const tabs = Array.from(strip.querySelectorAll<HTMLElement>('[role="tab"]'));
                const boxes = tabs.map((tab) => {
                    const box = tab.getBoundingClientRect();
                    return { left: box.left, width: box.width, right: box.right };
                });
                const gap = gapAt(boxes, x);
                const stripBox = strip.getBoundingClientRect();
                const areaBox = areaRef.current?.getBoundingClientRect();
                const previous = boxes[gap - 1];
                const next = boxes[gap];
                const lineX =
                    previous !== undefined && next !== undefined
                        ? (previous.right + next.left) / 2
                        : next !== undefined
                          ? next.left
                          : previous !== undefined
                            ? previous.right
                            : stripBox.left;
                return {
                    kind: 'strip',
                    groupId,
                    key,
                    gap,
                    left: (areaBox?.left ?? 0) === 0 ? lineX : lineX - (areaBox?.left ?? 0),
                    top: stripBox.top - (areaBox?.top ?? 0),
                    height: stripBox.height,
                };
            }

            if (body === 'none') return null;
            const rect = pane.getBoundingClientRect();
            const side = edgeAt(
                { left: rect.left, top: rect.top, width: rect.width, height: rect.height },
                x,
                y
            );
            if (side === null && body === 'edges') return null;
            return { kind: 'body', groupId, side: side ?? 'middle', key };
        },
        [areaRef]
    );

    const applyDrop = useCallback(
        (key: TabKey, target: HoverTarget) => {
            setNarrowId(target.groupId);
            setState((previous) =>
                target.kind === 'strip'
                    ? applyStripDrop(previous, key, target.groupId, target.gap)
                    : applyDropToLayout(previous, key, target)
            );
        },
        [setNarrowId, setState]
    );

    const onTabPointerDown = useCallback(
        (event: React.PointerEvent<HTMLElement>, key: TabKey, groupId: string) => {
            event.currentTarget.focus();
            if (event.button !== 0) return;
            const target = event.target as HTMLElement | null;
            if (target?.closest('.wb-tab-close, .wb-tab-lock') !== null) return;
            if (isLockedTab(key)) return;
            const next: TabDrag = {
                key,
                groupId,
                x: event.clientX,
                y: event.clientY,
                pointerId: event.pointerId,
                active: false,
            };
            tabDragRef.current = next;
            setTabDrag(next);
            suppressClickRef.current = false;
        },
        [isLockedTab]
    );

    useEffect(() => {
        const move = (event: PointerEvent) => {
            const current = tabDragRef.current;
            if (current === null || event.pointerId !== current.pointerId) return;
            if (!current.active) {
                if (Math.hypot(event.clientX - current.x, event.clientY - current.y) < 6) return;
                current.active = true;
                suppressClickRef.current = true;
                // Position changes live in the ref; this is the only render the drag needs.
                setTabDrag({ ...current });
            }
            setHoverState(hoverAt(event.clientX, event.clientY, current.key, 'edges'));
            event.preventDefault();
        };
        let clickReset: number | undefined;
        const cancel = (event: Event) => {
            if (tabDragRef.current === null) return;
            if ('pointerId' in event && event.pointerId !== tabDragRef.current.pointerId) return;
            suppressClickRef.current = false;
            tabDragRef.current = null;
            setTabDrag(null);
            setHoverState(null);
        };
        const finish = (event: PointerEvent) => {
            const current = tabDragRef.current;
            if (current === null || event.pointerId !== current.pointerId) return;
            const target = current.active
                ? (hoverAt(event.clientX, event.clientY, current.key, 'edges') ?? hoverRef.current)
                : null;
            tabDragRef.current = null;
            setTabDrag(null);
            setHoverState(null);
            if (current.active) {
                if (target !== null) {
                    const allowed =
                        target.kind === 'strip'
                            ? canApplyStripDrop(stateRef.current, current.key, target.groupId)
                            : canApplyDrop(stateRef.current, current.key, target);
                    if (allowed) applyDrop(current.key, target);
                }
                window.clearTimeout(clickReset);
                clickReset = window.setTimeout(() => {
                    suppressClickRef.current = false;
                }, 0);
            }
        };
        window.addEventListener('pointermove', move, { passive: false });
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', cancel);
        window.addEventListener('blur', cancel);
        return () => {
            window.clearTimeout(clickReset);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', finish);
            window.removeEventListener('pointercancel', cancel);
            window.removeEventListener('blur', cancel);
        };
    }, [hoverAt, setHoverState, applyDrop]);

    // Dragging a session row in from the host sidebar.
    useEffect(() => {
        const onDragStart = (event: DragEvent) => {
            const target = event.target as Element | null;
            const row = target?.closest?.('[data-row-key^="session:"]') as HTMLElement | null;
            if (row === null || row === undefined || row.closest('[data-workbench]') !== null)
                return;
            const key = row.getAttribute('data-row-key') ?? '';
            const id = key.slice('session:'.length);
            if (id === '') return;
            sidebarDragRef.current = { id };
            suppressClickRef.current = false;
        };
        const insideArea = (x: number, y: number): boolean => {
            const area = areaRef.current;
            if (area === null) return false;
            const rect = area.getBoundingClientRect();
            return x >= rect.left && x <= rect.right && y >= rect.top && y <= rect.bottom;
        };
        const onDragOver = (event: DragEvent) => {
            const source = sidebarDragRef.current;
            if (source === null) return;
            if (!insideArea(event.clientX, event.clientY)) {
                setHoverState(null);
                return;
            }
            event.preventDefault();
            event.stopPropagation();
            // Synthetic events and some browsers expose an undefined dataTransfer.
            if (event.dataTransfer !== null && event.dataTransfer !== undefined) {
                event.dataTransfer.dropEffect = 'move';
            }
            setHoverState(hoverAt(event.clientX, event.clientY, sessionKey(source.id), 'center'));
        };
        const onDrop = (event: DragEvent) => {
            const source = sidebarDragRef.current;
            if (source === null) return;
            const target = insideArea(event.clientX, event.clientY)
                ? hoverAt(event.clientX, event.clientY, sessionKey(source.id), 'center')
                : null;
            sidebarDragRef.current = null;
            setHoverState(null);
            // Leave unrelated drops to the host: only intercept a drop we can apply.
            if (target === null) return;
            const allowed =
                target.kind === 'strip'
                    ? canApplyStripDrop(stateRef.current, sessionKey(source.id), target.groupId)
                    : canApplyDrop(stateRef.current, sessionKey(source.id), target);
            if (!allowed) return;
            event.preventDefault();
            event.stopPropagation();
            applyDrop(sessionKey(source.id), target);
        };
        const onDragEnd = () => {
            sidebarDragRef.current = null;
            setHoverState(null);
        };
        window.addEventListener('dragstart', onDragStart, true);
        window.addEventListener('dragover', onDragOver, true);
        window.addEventListener('drop', onDrop, true);
        window.addEventListener('dragend', onDragEnd, true);
        return () => {
            window.removeEventListener('dragstart', onDragStart, true);
            window.removeEventListener('dragover', onDragOver, true);
            window.removeEventListener('drop', onDrop, true);
            window.removeEventListener('dragend', onDragEnd, true);
        };
    }, [hoverAt, setHoverState, applyDrop, areaRef]);

    return {
        hover,
        tabDrag,
        suppressClick,
        onTabPointerDown,
    };
}
