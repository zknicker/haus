import { tooltipVariants } from '@heroui/styles';
import * as React from 'react';
import { createPortal } from 'react-dom';
import {
    placeTooltipGroup,
    type TooltipGroupBox,
    type TooltipGroupPlacement,
    type TooltipGroupState,
} from './tooltip-group-model.ts';

const tooltipOffset = 3;

export function TooltipGroupSurface({
    onExited,
    placement,
    state,
}: {
    onExited: () => void;
    placement: TooltipGroupPlacement;
    state: Exclude<TooltipGroupState, { phase: 'closed' }>;
}) {
    const labelRef = React.useRef<HTMLSpanElement>(null);
    const [box, setBox] = React.useState<TooltipGroupBox | null>(null);
    const { current, motion, phase, previous, serial } = state;
    React.useLayoutEffect(() => {
        const trigger = current.triggerRef.current;
        const label = labelRef.current;
        if (!(trigger && label)) {
            return;
        }
        setBox(
            placeTooltipGroup({
                offset: tooltipOffset,
                placement,
                size: { height: label.offsetHeight, width: label.offsetWidth },
                trigger: trigger.getBoundingClientRect(),
                viewport: { height: window.innerHeight, width: window.innerWidth },
            })
        );
    }, [current, placement]);
    useCloseOnScroll(current.close);
    useExitFallback(phase === 'closing', onExited);
    return createPortal(
        <div
            className={`${tooltipVariants().base()} tooltip--group`}
            data-entering={box && motion === 'enter' && phase === 'open' ? 'true' : undefined}
            data-exiting={phase === 'closing' ? 'true' : undefined}
            data-motion={motion}
            data-placement={box?.placement ?? placement}
            id={current.id}
            onAnimationEnd={(event) => {
                if (event.target === event.currentTarget && phase === 'closing') {
                    onExited();
                }
            }}
            role="tooltip"
            style={surfaceStyle(box)}
        >
            {motion === 'move' && previous ? (
                <span
                    aria-hidden="true"
                    className="tooltip-group__label"
                    data-previous=""
                    key={`previous-${serial}`}
                >
                    {previous.content}
                </span>
            ) : null}
            <span
                className="tooltip-group__label"
                data-current=""
                key={`current-${serial}`}
                ref={labelRef}
            >
                {current.content}
            </span>
        </div>,
        document.body
    );
}

function surfaceStyle(box: TooltipGroupBox | null) {
    if (!box) {
        return { visibility: 'hidden' } satisfies React.CSSProperties;
    }
    return {
        '--trigger-anchor-point': `${box.anchor.x}px ${box.anchor.y}px`,
        height: box.height,
        translate: `${box.x}px ${box.y}px`,
        width: box.width,
    } as React.CSSProperties;
}

function useExitFallback(closing: boolean, onExited: () => void) {
    React.useEffect(() => {
        if (!closing) {
            return;
        }
        const timer = window.setTimeout(onExited, exitFallbackMs);
        return () => window.clearTimeout(timer);
    }, [closing, onExited]);
}

const exitFallbackMs = 200;

function useCloseOnScroll(close: () => void) {
    React.useEffect(() => {
        window.addEventListener('scroll', close, { capture: true, passive: true });
        return () => window.removeEventListener('scroll', close, { capture: true });
    }, [close]);
}
