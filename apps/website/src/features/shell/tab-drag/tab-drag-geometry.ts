import type { PaneSide } from '../../../hooks/desktop-tabs/desktop-tabs-model.ts';

export interface Point {
    x: number;
    y: number;
}

export interface Rect {
    bottom: number;
    left: number;
    right: number;
    top: number;
}

export interface Span {
    left: number;
    right: number;
}

export interface Slot {
    index: number;
    row: PaneSide;
}

export interface TabBox {
    id: string;
    left: number;
    width: number;
}

export interface RowLayout {
    bounds: Rect;
    gap: number;
    port: Span;
    row: PaneSide;
    start: number;
    tabs: readonly TabBox[];
}

export interface BandLayout {
    band: Rect;
    rows: readonly RowLayout[];
    viewportWidth: number;
}

export const dragActivationPx = 5;
export const detachThresholdPx = 25;

export function isDragActivated(start: Point, current: Point): boolean {
    return Math.hypot(current.x - start.x, current.y - start.y) >= dragActivationPx;
}

export function shouldDetach(pointer: Point, layout: BandLayout): boolean {
    const { band, viewportWidth } = layout;
    return (
        pointer.y < band.top - detachThresholdPx ||
        pointer.y > band.bottom + detachThresholdPx ||
        pointer.x < -detachThresholdPx ||
        pointer.x > viewportWidth + detachThresholdPx
    );
}

export function rowAt(rows: readonly RowLayout[], x: number): RowLayout | null {
    let nearest: RowLayout | null = null;
    let distance = Number.POSITIVE_INFINITY;
    for (const row of rows) {
        if (x >= row.bounds.left && x <= row.bounds.right) {
            return row;
        }
        const away = x < row.bounds.left ? row.bounds.left - x : x - row.bounds.right;
        if (away < distance) {
            distance = away;
            nearest = row;
        }
    }
    return nearest;
}

export function slotIndex(
    left: number,
    row: Pick<RowLayout, 'gap' | 'start'>,
    others: readonly TabBox[]
): number {
    let best = 0;
    let bestDistance = Number.POSITIVE_INFINITY;
    let edge = row.start;
    for (let index = 0; index <= others.length; index += 1) {
        const distance = Math.abs(left - edge);
        if (distance < bestDistance) {
            best = index;
            bestDistance = distance;
        }
        edge += (others[index]?.width ?? 0) + row.gap;
    }
    return best;
}

export interface DraggedBlock {
    draggedIds: readonly string[];
    draggedWidth: number;
    grabX: number;
    pointer: Point;
}

export function resolveSlot(layout: BandLayout, input: DraggedBlock): Slot | null {
    const row = rowAt(layout.rows, input.pointer.x);
    if (!row) {
        return null;
    }
    const others = row.tabs.filter((tab) => !input.draggedIds.includes(tab.id));
    return { index: slotIndex(shownLeft(layout, input), row, others), row: row.row };
}

export function draggedLeft(layout: BandLayout, input: DraggedBlock): number {
    const wanted = input.pointer.x - Math.min(input.grabX, input.draggedWidth);
    const rows = [...layout.rows].sort((a, b) => a.bounds.left - b.bounds.left);
    const first = rows[0];
    const last = rows.at(-1);
    if (!(first && last)) {
        return wanted;
    }
    const others = last.tabs.filter((tab) => !input.draggedIds.includes(tab.id));
    const end = others.length
        ? Math.max(...others.map((tab) => tab.left + tab.width)) + last.gap
        : last.start;
    return Math.min(Math.max(wanted, first.start), Math.max(first.start, end));
}

export function shownLeft(layout: BandLayout, input: DraggedBlock): number {
    const left = draggedLeft(layout, input);
    const rows = [...layout.rows].sort((a, b) => a.bounds.left - b.bounds.left);
    const first = rows[0];
    const last = rows.at(-1);
    if (!(first && last)) {
        return left;
    }
    const low = hiddenTabs(first, input.draggedIds).before > 0 ? first.port.left : left;
    const high =
        hiddenTabs(last, input.draggedIds).after > 0 ? last.port.right - input.draggedWidth : left;
    return Math.min(Math.max(left, low), Math.max(low, high));
}

export function hiddenTabs(
    row: Pick<RowLayout, 'port' | 'tabs'>,
    draggedIds: readonly string[]
): { after: number; before: number } {
    const others = row.tabs.filter((tab) => !draggedIds.includes(tab.id));
    if (others.length === 0) {
        return { after: 0, before: 0 };
    }
    const left = Math.min(...others.map((tab) => tab.left));
    const right = Math.max(...others.map((tab) => tab.left + tab.width));
    return {
        after: Math.max(0, Math.round(right - row.port.right)),
        before: Math.max(0, Math.round(row.port.left - left)),
    };
}

export function dragOffset(
    layout: BandLayout,
    input: Omit<DraggedBlock, 'draggedWidth'>
): number | null {
    const boxes = draggedBoxes(layout, input.draggedIds);
    const first = boxes[0];
    if (!first) {
        return null;
    }
    return draggedLeft(layout, { ...input, draggedWidth: blockWidth(layout, boxes) }) - first.left;
}

export function draggedBoxes(layout: BandLayout, draggedIds: readonly string[]): TabBox[] {
    const all = layout.rows.flatMap((row) => row.tabs);
    return draggedIds.flatMap((id) => all.filter((tab) => tab.id === id));
}

export function blockWidth(layout: BandLayout, boxes: readonly TabBox[]): number {
    const gap =
        layout.rows.find((row) => row.tabs.some((tab) => tab.id === boxes[0]?.id))?.gap ?? 0;
    const widths = boxes.reduce((sum, box) => sum + box.width, 0);
    return widths + gap * Math.max(0, boxes.length - 1);
}
