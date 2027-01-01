import { closestCenter, type CollisionDetection } from "@dnd-kit/core";
import { describe, expect, it } from "vitest";
import { nearestRow } from "../nearest-row";

const row = (top: number, height: number) => ({ top, height, bottom: top + height, left: 0, right: 100, width: 100 });
// A short row, a middle one and a tall one, as measured in the report editor.
const rects = new Map([
    ["short", row(277, 54)],
    ["middle", row(339, 77)],
    ["tall", row(423, 132)],
]);
const over = (rule: CollisionDetection, at: ReturnType<typeof row>, pointer: { x: number; y: number } | null = null) =>
    rule({
        active: { id: "x" },
        collisionRect: at,
        droppableRects: rects,
        droppableContainers: [...rects.keys()].map((id) => ({ id })),
        pointerCoordinates: pointer,
    } as unknown as Parameters<CollisionDetection>[0])[0].id;

describe("nearestRow", () => {
    it("lets a tall row pass a short one by keyboard, where centres would not", () => {
        expect(over(closestCenter, row(276, 132))).toBe("middle");
        expect(over(nearestRow, row(276, 132))).toBe("short");
    });
    it("names the last row when a short one is laid on its bottom", () => {
        expect(over(nearestRow, row(501, 54))).toBe("tall");
    });
    it("keeps the centres for a pointer", () => {
        expect(over(nearestRow, row(276, 132), { x: 1, y: 300 })).toBe("middle");
    });
});
