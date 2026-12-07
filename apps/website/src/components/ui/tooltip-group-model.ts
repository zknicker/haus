import type * as React from 'react';

export type TooltipGroupPlacement = 'top' | 'bottom' | 'left' | 'right';

export interface TooltipGroupEntry {
    close: () => void;
    content: React.ReactNode;
    id: string;
    triggerRef: React.RefObject<Element | null>;
}

export type TooltipGroupMotion = 'enter' | 'move' | 'swap';

export type TooltipGroupState =
    | { phase: 'closed' }
    | {
          current: TooltipGroupEntry;
          motion: TooltipGroupMotion;
          phase: 'open' | 'closing';
          previous: TooltipGroupEntry | null;
          serial: number;
      };

export type TooltipGroupEvent =
    | { entry: TooltipGroupEntry; reducedMotion: boolean; type: 'show' }
    | { id: string; reducedMotion: boolean; type: 'hide' }
    | { type: 'exited' };

export const closedTooltipGroup: TooltipGroupState = { phase: 'closed' };

export function reduceTooltipGroup(state: TooltipGroupState, event: TooltipGroupEvent) {
    if (event.type === 'show') {
        return showEntry(state, event.entry, event.reducedMotion);
    }
    if (state.phase === 'closed') {
        return state;
    }
    if (event.type === 'exited') {
        return state.phase === 'closing' ? closedTooltipGroup : state;
    }
    if (state.current.id !== event.id || state.phase === 'closing') {
        return state;
    }
    return event.reducedMotion
        ? closedTooltipGroup
        : ({ ...state, phase: 'closing' } satisfies TooltipGroupState);
}

export interface TooltipGroupRect {
    bottom: number;
    left: number;
    right: number;
    top: number;
}

export interface TooltipGroupBox {
    anchor: { x: number; y: number };
    height: number;
    placement: TooltipGroupPlacement;
    width: number;
    x: number;
    y: number;
}

export function placeTooltipGroup({
    offset,
    placement,
    size,
    trigger,
    viewport,
}: {
    offset: number;
    placement: TooltipGroupPlacement;
    size: { height: number; width: number };
    trigger: TooltipGroupRect;
    viewport: { height: number; width: number };
}) {
    const side = flipSide(placement, offset, size, trigger, viewport);
    const centerX = (trigger.left + trigger.right) / 2;
    const centerY = (trigger.top + trigger.bottom) / 2;
    const rawX = sideX(side, offset, size.width, trigger, centerX);
    const rawY = sideY(side, offset, size.height, trigger, centerY);
    const x = clamp(rawX, viewportPadding, viewport.width - size.width - viewportPadding);
    const y = clamp(rawY, viewportPadding, viewport.height - size.height - viewportPadding);
    return {
        anchor: {
            x: clamp(anchorX(side, size.width, centerX - x), 0, size.width),
            y: clamp(anchorY(side, size.height, centerY - y), 0, size.height),
        },
        height: size.height,
        placement: side,
        width: size.width,
        x,
        y,
    } satisfies TooltipGroupBox;
}

const viewportPadding = 8;

function showEntry(state: TooltipGroupState, entry: TooltipGroupEntry, reducedMotion: boolean) {
    if (state.phase === 'closed') {
        return {
            current: entry,
            motion: reducedMotion ? 'swap' : 'enter',
            phase: 'open',
            previous: null,
            serial: 0,
        } satisfies TooltipGroupState;
    }
    if (state.current.id === entry.id) {
        return { ...state, current: entry, phase: 'open' } satisfies TooltipGroupState;
    }
    return {
        current: entry,
        motion: reducedMotion ? 'swap' : 'move',
        phase: 'open',
        previous: reducedMotion ? null : state.current,
        serial: state.serial + 1,
    } satisfies TooltipGroupState;
}

function flipSide(
    placement: TooltipGroupPlacement,
    offset: number,
    size: { height: number; width: number },
    trigger: TooltipGroupRect,
    viewport: { height: number; width: number }
) {
    if (placement === 'top' && trigger.top - offset - size.height < viewportPadding) {
        return 'bottom';
    }
    if (
        placement === 'bottom' &&
        trigger.bottom + offset + size.height > viewport.height - viewportPadding
    ) {
        return 'top';
    }
    if (placement === 'left' && trigger.left - offset - size.width < viewportPadding) {
        return 'right';
    }
    if (
        placement === 'right' &&
        trigger.right + offset + size.width > viewport.width - viewportPadding
    ) {
        return 'left';
    }
    return placement;
}

function sideX(
    side: TooltipGroupPlacement,
    offset: number,
    width: number,
    trigger: TooltipGroupRect,
    centerX: number
) {
    if (side === 'left') {
        return trigger.left - offset - width;
    }
    if (side === 'right') {
        return trigger.right + offset;
    }
    return centerX - width / 2;
}

function sideY(
    side: TooltipGroupPlacement,
    offset: number,
    height: number,
    trigger: TooltipGroupRect,
    centerY: number
) {
    if (side === 'top') {
        return trigger.top - offset - height;
    }
    if (side === 'bottom') {
        return trigger.bottom + offset;
    }
    return centerY - height / 2;
}

function anchorX(side: TooltipGroupPlacement, width: number, triggerCenter: number) {
    if (side === 'left') {
        return width;
    }
    if (side === 'right') {
        return 0;
    }
    return triggerCenter;
}

function anchorY(side: TooltipGroupPlacement, height: number, triggerCenter: number) {
    if (side === 'top') {
        return height;
    }
    if (side === 'bottom') {
        return 0;
    }
    return triggerCenter;
}

function clamp(value: number, min: number, max: number) {
    return Math.min(Math.max(value, min), Math.max(min, max));
}
