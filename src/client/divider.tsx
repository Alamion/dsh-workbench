import {
    type Dispatch,
    type SetStateAction,
    useCallback,
    useEffect,
    useRef,
    useState,
} from 'react';

import { collapseByDrag, collapsePrimary, setSplitWeights } from './layout/actions';
import { moveDivider, weightsOf } from './layout/geometry';
import {
    COLLAPSED_SIZE,
    type DividerPlace,
    type LayoutState,
    type SplitDirection,
} from './layout/tree';

/** One draggable divider between two split children. */
export function Divider({
    divider,
    disabled,
    label,
    onStart,
    onEqualize,
    onNudge,
    onCollapse,
}: {
    divider: DividerPlace;
    disabled: boolean;
    label: string;
    onStart: (event: React.PointerEvent<HTMLDivElement>, divider: DividerPlace) => void;
    onEqualize: (divider: DividerPlace) => void;
    onNudge: (divider: DividerPlace, delta: number) => void;
    onCollapse: (divider: DividerPlace) => void;
}) {
    const total = divider.sizes.reduce((sum, size) => sum + size, 0) || 1;
    const percent = Math.round((divider.sizes[divider.index]! / total) * 100);
    return (
        // eslint-disable-next-line jsx-a11y/no-noninteractive-element-interactions -- WAI-ARIA separator with tabindex is keyboard-resizable
        <div
            className="wb-divider"
            data-direction={divider.direction}
            data-disabled={disabled ? '' : undefined}
            role="separator"
            tabIndex={disabled ? -1 : 0}
            aria-label={label}
            aria-orientation={divider.direction === 'row' ? 'vertical' : 'horizontal'}
            aria-keyshortcuts={
                divider.direction === 'row' ? 'ArrowLeft ArrowRight' : 'ArrowUp ArrowDown'
            }
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={percent}
            onKeyDown={(event) => {
                if (disabled) return;
                const step = event.shiftKey ? 64 : 16;
                if (event.key === 'Enter') {
                    event.preventDefault();
                    onCollapse(divider);
                    return;
                }
                if (event.key === 'ArrowLeft' && divider.direction === 'row') {
                    event.preventDefault();
                    onNudge(divider, -step);
                } else if (event.key === 'ArrowRight' && divider.direction === 'row') {
                    event.preventDefault();
                    onNudge(divider, step);
                } else if (event.key === 'ArrowUp' && divider.direction === 'column') {
                    event.preventDefault();
                    onNudge(divider, -step);
                } else if (event.key === 'ArrowDown' && divider.direction === 'column') {
                    event.preventDefault();
                    onNudge(divider, step);
                }
            }}
            style={{
                left: divider.rect.left,
                top: divider.rect.top,
                width: divider.rect.width,
                height: divider.rect.height,
            }}
            onPointerDown={(event) => {
                if (disabled) return;
                event.currentTarget.focus();
                onStart(event, divider);
            }}
            onDoubleClick={() => {
                if (!disabled) onEqualize(divider);
            }}
            onContextMenu={(event) => event.preventDefault()}
        />
    );
}

interface DragState {
    pointerId: number;
    path: number[];
    index: number;
    direction: SplitDirection;
    sizes: number[];
    mins: number[];
    start: number;
    current: number[];
    /** Unclamped size of the start child at the last pointer position. */
    raw: number;
}

export function useDivider(setState: Dispatch<SetStateAction<LayoutState>>) {
    const [drag, setDrag] = useState<DragState | null>(null);
    const dragRef = useRef<DragState | null>(null);
    const commitWeights = useCallback(
        (path: number[], weights: number[]) => {
            setState((previous) => setSplitWeights(previous, path, weights));
        },
        [setState]
    );

    const startDrag = useCallback(
        (event: React.PointerEvent<HTMLDivElement>, divider: DividerPlace) => {
            if (dragRef.current || event.button > 0) return;
            if (divider.sizes[divider.index] === COLLAPSED_SIZE) return;
            if (divider.sizes[divider.index + 1] === COLLAPSED_SIZE) return;
            event.preventDefault();
            const next: DragState = {
                pointerId: event.pointerId,
                path: [...divider.path],
                index: divider.index,
                direction: divider.direction,
                sizes: [...divider.sizes],
                mins: [...divider.mins],
                start: divider.direction === 'row' ? event.clientX : event.clientY,
                current: [...divider.sizes],
                raw: divider.sizes[divider.index]!,
            };
            dragRef.current = next;
            setDrag(next);
        },
        []
    );

    const dragging = drag !== null;
    useEffect(() => {
        if (!dragging) return;
        const position = (event: PointerEvent) =>
            dragRef.current?.direction === 'row' ? event.clientX : event.clientY;
        const apply = (event: PointerEvent) => {
            const current = dragRef.current;
            if (current === null) return;
            const before = current.sizes[current.index]! + (position(event) - current.start);
            const sizes = moveDivider(current.sizes, current.index, before, current.mins);
            const next = { ...current, current: sizes, raw: before };
            dragRef.current = next;
            setDrag(next);
        };
        // Pointer moves are coalesced to one preview render per animation frame.
        let frame = 0;
        let latest: PointerEvent | null = null;
        const raf =
            window.requestAnimationFrame?.bind(window) ??
            ((callback: FrameRequestCallback) => window.setTimeout(callback, 16));
        const cancelRaf =
            window.cancelAnimationFrame?.bind(window) ?? ((handle: number) => clearTimeout(handle));
        const flush = () => {
            frame = 0;
            const event = latest;
            latest = null;
            if (event !== null) apply(event);
        };
        const move = (event: PointerEvent) => {
            if (event.pointerId !== dragRef.current?.pointerId) return;
            latest = event;
            if (frame === 0) frame = raf(flush);
        };
        const finish = (up: PointerEvent) => {
            if (up.pointerId !== dragRef.current?.pointerId) return;
            if (frame !== 0) cancelRaf(frame);
            frame = 0;
            const event = latest;
            latest = null;
            if (event !== null) apply(event);
            const current = dragRef.current;
            dragRef.current = null;
            setDrag(null);
            if (current === null) return;
            setState((previous) => {
                const collapsed = collapseByDrag(
                    previous,
                    current.path,
                    current.index,
                    current.raw,
                    current.sizes,
                    current.mins
                );
                return (
                    collapsed ?? setSplitWeights(previous, current.path, weightsOf(current.current))
                );
            });
        };
        const cancel = (event: Event) => {
            if ('pointerId' in event && event.pointerId !== dragRef.current?.pointerId) return;
            if (frame !== 0) cancelRaf(frame);
            frame = 0;
            latest = null;
            dragRef.current = null;
            setDrag(null);
        };
        window.addEventListener('pointermove', move);
        window.addEventListener('pointerup', finish);
        window.addEventListener('pointercancel', cancel);
        window.addEventListener('blur', cancel);
        return () => {
            if (frame !== 0) cancelRaf(frame);
            window.removeEventListener('pointermove', move);
            window.removeEventListener('pointerup', finish);
            window.removeEventListener('pointercancel', cancel);
            window.removeEventListener('blur', cancel);
        };
    }, [dragging, setState]);

    const nudgeDivider = useCallback(
        (divider: DividerPlace, delta: number) => {
            const sizes = moveDivider(
                divider.sizes,
                divider.index,
                divider.sizes[divider.index]! + delta,
                divider.mins
            );
            commitWeights(divider.path, weightsOf(sizes));
        },
        [commitWeights]
    );

    const collapseAtDivider = useCallback(
        (divider: DividerPlace) => {
            setState((previous) => {
                const collapsed = collapsePrimary(
                    previous,
                    divider.path,
                    divider.index,
                    divider.sizes
                );
                return collapsed ?? previous;
            });
        },
        [setState]
    );

    const equalize = useCallback(
        (divider: DividerPlace) => {
            const sizes = [...divider.sizes];
            const pair = sizes[divider.index]! + sizes[divider.index + 1]!;
            const half = Math.round(pair / 2);
            const next = moveDivider(sizes, divider.index, half, divider.mins);
            commitWeights(divider.path, weightsOf(next));
        },
        [commitWeights]
    );

    return { drag, startDrag, nudgeDivider, collapseAtDivider, equalize };
}
