import { type BulbSlot, bulbSlots } from './geometry.ts';

const stripSelector = ':scope > .app-shell-titlebar-strip';
const controlSelector = ':scope > *';

export interface RooflineLayout {
    bulbs: readonly BulbSlot[];
    height: number;
    width: number;
}

export const emptyLayout: RooflineLayout = { bulbs: [], height: 0, width: 0 };

export function rooflineStrip(root: HTMLElement) {
    return root.parentElement?.querySelector<HTMLElement>(stripSelector) ?? null;
}

export function measureRoofline(root: HTMLElement) {
    const box = root.getBoundingClientRect();
    const controls = [...(rooflineStrip(root)?.querySelectorAll(controlSelector) ?? [])]
        .map((control) => control.getBoundingClientRect())
        .filter((rect) => rect.width > 0);
    return {
        bulbs: bulbSlots({
            skip: controls.map((rect) => ({
                end: rect.right - box.left,
                start: rect.left - box.left,
            })),
            width: box.width,
        }),
        height: box.height,
        width: box.width,
    } satisfies RooflineLayout;
}
