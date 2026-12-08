import type { PaneSide } from '../../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { measureBand } from './tab-band-dom.ts';
import { type BandLayout, hiddenTabs, type Point } from './tab-drag-geometry.ts';
import type { TabDragState } from './tab-drag-machine.ts';

const edgeZonePx = 24;
const maxStepPx = 16;

export function createTabAutoScroll(
    band: () => HTMLElement | null,
    state: () => TabDragState,
    move: (point: Point) => void
) {
    let frame = 0;

    const target = () => {
        const element = band();
        const drag = state();
        if (!(element && drag.phase === 'attached')) {
            return null;
        }
        const step = autoScrollStep(measureBand(element), drag.slot.row, {
            draggedIds: drag.tabIds,
            pointerX: drag.pointer.x,
        });
        const list = element.querySelector<HTMLElement>(
            `[data-tab-row="${drag.slot.row}"] .workspace-tab-list`
        );
        return step !== 0 && list ? { list, pointer: drag.pointer, step } : null;
    };

    return {
        check() {
            if (frame !== 0 || !target()) {
                return;
            }
            frame = requestAnimationFrame(() => {
                frame = 0;
                const next = target();
                if (next) {
                    next.list.scrollLeft += next.step;
                    move(next.pointer);
                }
            });
        },
        stop() {
            cancelAnimationFrame(frame);
            frame = 0;
        },
    };
}

export function autoScrollStep(
    layout: BandLayout,
    row: PaneSide,
    { draggedIds, pointerX }: { draggedIds: readonly string[]; pointerX: number }
): number {
    const rows = [...layout.rows].sort((a, b) => a.bounds.left - b.bounds.left);
    const drawing = rows.find((candidate) => candidate.row === row);
    if (!drawing) {
        return 0;
    }
    const hidden = hiddenTabs(drawing, draggedIds);
    const { port } = drawing;
    const mayScrollStart = rows[0] === drawing || pointerX >= port.left;
    const mayScrollEnd = rows.at(-1) === drawing || pointerX <= port.right;
    const pastStart = edgeZonePx - (pointerX - port.left);
    const pastEnd = edgeZonePx - (port.right - pointerX);
    if (hidden.before > 0 && mayScrollStart && pastStart > 0) {
        return -Math.min(hidden.before, speed(pastStart));
    }
    if (hidden.after > 0 && mayScrollEnd && pastEnd > 0) {
        return Math.min(hidden.after, speed(pastEnd));
    }
    return 0;
}

function speed(depth: number): number {
    return Math.max(1, Math.round(Math.min(1, depth / (2 * edgeZonePx)) * maxStepPx));
}
