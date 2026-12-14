/** How far past a minimum a drag must end before the pane collapses instead of clamping. */
export const COLLAPSE_AFTER = 80;

/** The smallest a group may be drawn beside or above another (pane minimums). */
export const MIN_PANE_WIDTH = 320;
export const MIN_PANE_HEIGHT = 200;
export const DIVIDER_SIZE = 6;
/** A window below this width (the `md` breakpoint) shows one pane at a time. */
export const SIDE_BY_SIDE_WIDTH = 768;

/**
 * Sizes for children with these weights in `room` px along one axis (dividers already taken out):
 * proportional to the weights, none under its minimum when there is room for all, whole pixels
 * adding up to the room.
 */
export function fitSizes(
    weights: readonly number[],
    room: number,
    mins: readonly number[] = weights.map(() => MIN_PANE_WIDTH)
): number[] {
    const count = weights.length;
    if (count === 0) return [];
    const space = Math.max(0, room);
    const total = weights.reduce((sum, weight) => sum + (weight || 1), 0) || count;
    let sizes = weights.map((weight) => (space * (weight || 1)) / total);
    if (space >= mins.reduce((sum, min) => sum + min, 0)) {
        const low = sizes.map((value, index) => value < mins[index]!);
        const deficit = sizes.reduce(
            (sum, value, index) => sum + (low[index] ? mins[index]! - value : 0),
            0
        );
        const spare = sizes.reduce(
            (sum, value, index) => sum + (low[index] ? 0 : value - mins[index]!),
            0
        );
        if (deficit > 0 && spare > 0) {
            sizes = sizes.map((value, index) =>
                low[index] ? mins[index]! : value - ((value - mins[index]!) * deficit) / spare
            );
        }
    }
    const whole = sizes.map(Math.floor);
    whole[count - 1] = Math.max(0, whole[count - 1]! + space - whole.reduce((a, b) => a + b, 0));
    return whole;
}

/** Weights with an average of 1 for these sizes (what the layout stores). */
export function weightsOf(sizes: readonly number[]): number[] {
    const mean = sizes.reduce((sum, value) => sum + value, 0) / (sizes.length || 1) || 1;
    return sizes.map((value) => Math.round((value / mean) * 1000) / 1000);
}

/**
 * The sizes after the divider after child `index` moved so that child is `before` px long; both
 * neighbours keep their minimums.
 */
export function moveDivider(
    sizes: readonly number[],
    index: number,
    before: number,
    mins: readonly number[] = sizes.map(() => MIN_PANE_WIDTH)
): number[] {
    const pair = sizes[index]! + sizes[index + 1]!;
    if (!Number.isFinite(pair) || pair <= 0) return [...sizes];
    const firstMin = Math.max(0, mins[index] ?? 0);
    const secondMin = Math.max(0, mins[index + 1] ?? 0);
    let low = firstMin;
    let high = pair - secondMin;
    if (low > high) {
        // Cramped layouts cannot honor both minimums; scale them to the pair so
        // sizes stay non-negative and still add up to the original pair.
        const total = firstMin + secondMin || 1;
        low = (pair * firstMin) / total;
        high = pair - (pair * secondMin) / total;
    }
    const bounded = Math.round(Math.min(high, Math.max(low, before)));
    return sizes.map((value, position) =>
        position === index ? bounded : position === index + 1 ? pair - bounded : value
    );
}
