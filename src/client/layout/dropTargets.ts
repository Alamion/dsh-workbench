import type { SplitSide } from './tree';

/** Where a dragged tab would land (workbench). */
export type DropTarget =
    | { kind: 'strip'; groupId: string; gap: number }
    | { kind: 'middle'; groupId: string }
    | { kind: 'edge'; groupId: string; side: SplitSide };

/** The share of a group's width or height, from each side, that splits it. */
const EDGE_SHARE = 0.25;

interface Box {
    left: number;
    top: number;
    width: number;
    height: number;
}

/** The edge of the box the point is nearest to, if it is in that edge's outer quarter. */
export function edgeAt(box: Box, x: number, y: number): SplitSide | null {
    if (box.width <= 0 || box.height <= 0) return null;
    const across = (x - box.left) / box.width;
    const down = (y - box.top) / box.height;
    const distances: [SplitSide, number][] = [
        ['left', across],
        ['right', 1 - across],
        ['top', down],
        ['bottom', 1 - down],
    ];
    const [side, distance] = distances.reduce((nearest, candidate) =>
        candidate[1] < nearest[1] ? candidate : nearest
    );
    return distance < EDGE_SHARE ? side : null;
}

/** The gap of a strip a point falls in: before every tab whose middle is right of it. */
export function gapAt(tabs: readonly Pick<Box, 'left' | 'width'>[], x: number): number {
    const index = tabs.findIndex((tab) => x < tab.left + tab.width / 2);
    return index === -1 ? tabs.length : index;
}

/** The side of a dock compass square, and the gap between squares (workbench). */
export const COMPASS_SQUARE = 36;
const COMPASS_STEP = COMPASS_SQUARE + 4;

/** Where each square of a dock compass sits, from the middle of the group's page. */
export const COMPASS_OFFSETS: Record<'middle' | SplitSide, { x: number; y: number }> = {
    middle: { x: 0, y: 0 },
    left: { x: -COMPASS_STEP, y: 0 },
    right: { x: COMPASS_STEP, y: 0 },
    top: { x: 0, y: -COMPASS_STEP },
    bottom: { x: 0, y: COMPASS_STEP },
};

/**
 * The square of the dock compass in the middle of `box` that the point is on: the middle, or a
 * side the group may split on (`sides`). A floating window docks only there, so it can be moved
 * over the groups freely.
 */
export function compassAt(
    box: Box,
    x: number,
    y: number,
    sides: readonly SplitSide[]
): 'middle' | SplitSide | null {
    const centerX = box.left + box.width / 2;
    const centerY = box.top + box.height / 2;
    const half = COMPASS_SQUARE / 2;
    for (const place of ['middle', ...sides] as const) {
        const offset = COMPASS_OFFSETS[place];
        if (
            Math.abs(x - (centerX + offset.x)) <= half &&
            Math.abs(y - (centerY + offset.y)) <= half
        ) {
            return place;
        }
    }
    return null;
}

/** The side a body drop takes: an edge when splitting there is allowed, else the middle. */
export function bodyTarget(
    groupId: string,
    side: SplitSide | null,
    canSplit: (side: SplitSide) => boolean
): DropTarget {
    return side && canSplit(side) ? { kind: 'edge', groupId, side } : { kind: 'middle', groupId };
}
