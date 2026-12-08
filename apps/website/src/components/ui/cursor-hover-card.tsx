import { Tooltip } from '@heroui/react';
import * as React from 'react';
import { useCloseWhenAppLeaves } from '../../hooks/shell/use-close-when-app-leaves.ts';
import { cn } from '../../lib/utils.ts';

const viewportPadding = 12;
const pointerGap = 15;

export const entityHoverDelay = { close: 150, open: 400 } as const;

/**
 * The one hover-card material: always-dark glass with a compact inset, in
 * both app themes. `dark` scopes HeroUI's own dark tokens onto the card.
 */
export const hausHoverCardClassName = 'haus-hover-card dark';

/** A hover card that follows the app theme: light on light, dark on dark. */
export const hausThemedHoverCardClassName = 'haus-hover-card haus-hover-card--themed';

interface CursorPositionInput {
    bounds: Pick<DOMRect, 'height' | 'left' | 'top' | 'width'>;
    clientX: number;
    clientY: number;
}

export function CursorHoverCard({
    children,
    className,
    content,
    onHoverIntent,
    onOpenChange,
    revealed,
    theme = 'dark',
    triggerClassName,
}: {
    children: React.ReactNode;
    className?: string;
    content: React.ReactNode;
    onHoverIntent?: () => void;
    onOpenChange?: (open: boolean) => void;
    revealed?: boolean;
    /** `dark` is the always-dark glass; `app` follows the app theme. */
    theme?: 'app' | 'dark';
    /**
     * Layout for the trigger wrapper itself. The wrapper is a real box in its
     * parent's layout, so a trigger inside a flex row needs `min-w-0` on it —
     * the class cannot reach from inside `children`.
     */
    triggerClassName?: string;
}) {
    const [open, setOpen] = React.useState(false);
    const contentRef = React.useRef<HTMLElement>(null);
    const pointerRef = React.useRef<CursorPositionInput | null>(null);
    const repositionFrameRef = React.useRef<number | null>(null);
    const triggerRef = React.useRef<HTMLSpanElement>(null);
    const offsetRef = React.useRef({ x: 0, y: 0 });

    const applyOffset = React.useCallback((x: number, y: number) => {
        offsetRef.current = { x, y };
        contentRef.current?.style.setProperty('--cursor-hover-x', `${x}px`);
        contentRef.current?.style.setProperty('--cursor-hover-y', `${y}px`);
    }, []);

    const applyPointerOffset = React.useCallback(
        (input: CursorPositionInput) => {
            const surface = contentRef.current?.getBoundingClientRect();
            const currentOffset = offsetRef.current;
            const offset = getCursorHoverOffset({
                ...input,
                surfaceBounds: surface
                    ? {
                          bottom: surface.bottom - currentOffset.y,
                          left: surface.left - currentOffset.x,
                          right: surface.right - currentOffset.x,
                          top: surface.top - currentOffset.y,
                      }
                    : undefined,
                viewport: surface
                    ? { height: window.innerHeight, width: window.innerWidth }
                    : undefined,
            });
            applyOffset(offset.x, offset.y);
        },
        [applyOffset]
    );
    // The surface's own box sits at the viewport origin, so a zero offset
    // pins it top-left; pointerless opens anchor to the trigger instead.
    const anchorToTrigger = React.useCallback(() => {
        const bounds = triggerRef.current?.getBoundingClientRect();
        if (!bounds) {
            return;
        }
        const input = {
            bounds,
            clientX: bounds.left,
            clientY: bounds.top,
        } satisfies CursorPositionInput;
        pointerRef.current = input;
        applyPointerOffset(input);
    }, [applyPointerOffset]);
    const handlePointerMove = React.useCallback(
        (event: React.PointerEvent<HTMLSpanElement>) => {
            if (event.pointerType !== 'mouse') {
                anchorToTrigger();
                return;
            }

            const bounds = triggerRef.current?.getBoundingClientRect();
            if (!bounds) {
                return;
            }

            const input = {
                bounds,
                clientX: event.clientX,
                clientY: event.clientY,
            } satisfies CursorPositionInput;
            pointerRef.current = input;
            applyPointerOffset(input);
        },
        [anchorToTrigger, applyPointerOffset]
    );
    const handleOpenChange = React.useCallback(
        (open: boolean) => {
            setOpen(open);
            onOpenChange?.(open);
        },
        [onOpenChange]
    );
    const syncRevealed = React.useEffectEvent((next: boolean) => {
        if (next) {
            anchorToTrigger();
        }
        handleOpenChange(next);
    });
    React.useLayoutEffect(() => {
        if (revealed !== undefined) {
            syncRevealed(revealed);
        }
    }, [revealed]);
    useCloseWhenAppLeaves(open, () => handleOpenChange(false));

    return (
        <Tooltip
            closeDelay={0}
            delay={entityHoverDelay.open}
            isOpen={open}
            onOpenChange={handleOpenChange}
        >
            {/* Inline wrapper stays on the baseline: `vertical-align: middle` on a
                plain inline span shifts the chip it wraps ~1.4px below the line. */}
            <Tooltip.Trigger<'span'>
                className={triggerClassName}
                onBlur={() => handleOpenChange(false)}
                onFocus={(event) => {
                    // A click focuses the link after React Aria closed the card on
                    // press; only keyboard focus opens it.
                    if (
                        !(event.target instanceof Element && event.target.matches(':focus-visible'))
                    ) {
                        return;
                    }
                    onHoverIntent?.();
                    anchorToTrigger();
                    handleOpenChange(true);
                }}
                onPointerEnter={onHoverIntent}
                onPointerMove={handlePointerMove}
                ref={triggerRef}
                render={(props) => <span {...props} />}
                role="presentation"
                tabIndex={-1}
            >
                {children}
            </Tooltip.Trigger>
            <Tooltip.Content
                className={cn(
                    'tooltip--card hover-card__content cursor-hover-card',
                    theme === 'app' ? hausThemedHoverCardClassName : hausHoverCardClassName,
                    className
                )}
                offset={10}
                placement="bottom start"
                ref={(element) => {
                    if (repositionFrameRef.current !== null) {
                        window.cancelAnimationFrame(repositionFrameRef.current);
                        repositionFrameRef.current = null;
                    }
                    contentRef.current = element;
                    if (!element) {
                        return;
                    }
                    element.style.setProperty('--cursor-hover-x', `${offsetRef.current.x}px`);
                    element.style.setProperty('--cursor-hover-y', `${offsetRef.current.y}px`);
                    repositionFrameRef.current = window.requestAnimationFrame(() => {
                        repositionFrameRef.current = null;
                        const pointer = pointerRef.current;
                        if (pointer && contentRef.current === element) {
                            applyPointerOffset(pointer);
                        }
                    });
                }}
            >
                {content}
            </Tooltip.Content>
        </Tooltip>
    );
}

export function getCursorHoverOffset({
    bounds,
    clientX,
    clientY,
    surfaceBounds,
    viewport,
}: {
    bounds: CursorPositionInput['bounds'];
    clientX: CursorPositionInput['clientX'];
    clientY: CursorPositionInput['clientY'];
    surfaceBounds?: Pick<DOMRect, 'bottom' | 'left' | 'right' | 'top'>;
    viewport?: { height: number; width: number };
}) {
    let x = clientX + pointerGap - (surfaceBounds?.left ?? bounds.left);
    let y = clientY - pointerGap - (surfaceBounds?.bottom ?? bounds.top + bounds.height + 10);

    if (surfaceBounds && viewport) {
        if (surfaceBounds.top + y < viewportPadding) {
            y = clientY + pointerGap - surfaceBounds.top;
        }
        x = constrainToViewport(x, {
            end: surfaceBounds.right,
            start: surfaceBounds.left,
            viewportSize: viewport.width,
        });
        y = constrainToViewport(y, {
            end: surfaceBounds.bottom,
            start: surfaceBounds.top,
            viewportSize: viewport.height,
        });
    }

    return { x: Math.round(x), y: Math.round(y) };
}

function constrainToViewport(
    value: number,
    {
        end,
        start,
        viewportSize,
    }: {
        end: number;
        start: number;
        viewportSize: number;
    }
) {
    const minimum = viewportPadding - start;
    const maximum = viewportSize - viewportPadding - end;
    if (minimum > maximum) {
        return (minimum + maximum) / 2;
    }
    return clamp(value, { maximum, minimum });
}

function clamp(value: number, bounds: { maximum: number; minimum: number }) {
    return Math.min(bounds.maximum, Math.max(bounds.minimum, value));
}
