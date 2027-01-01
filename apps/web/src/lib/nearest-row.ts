import { closestCenter, type CollisionDetection } from "@dnd-kit/core";

/**
 * Which row of a sortable list a dragged one is over. By keyboard it is laid on its target's top (going up) or bottom
 * (going down), so the nearest edge names it; by centres a tall row could never pass a short one.
 */
export const nearestRow: CollisionDetection = (args) => {
    if (args.pointerCoordinates) return closestCenter(args);
    const { top, bottom } = args.collisionRect;
    return args.droppableContainers
        .flatMap(({ id }) => {
            const r = args.droppableRects.get(id);
            return r ? [{ id, data: { value: Math.min(Math.abs(r.top - top), Math.abs(r.bottom - bottom)) } }] : [];
        })
        .sort((a, b) => a.data.value - b.data.value);
};
