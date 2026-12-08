import * as React from 'react';
import { cn } from '../../lib/utils.ts';
import { tracePad, useTraceDepthStyle } from './turn-trace-depth.tsx';
import { formatTraceDuration } from './turn-trace-duration.ts';
import type { TraceKind } from './turn-trace-kind.ts';
import type { TurnTraceLane, TurnTraceTiming } from './turn-trace-timing.ts';
import type { TurnTraceStatus } from './turn-trace-tool-model.ts';
import { TraceLane, TraceTrack } from './turn-trace-track.tsx';

export const traceGridClass =
    'grid grid-cols-[clamp(8rem,45%,28rem)_minmax(0,1fr)_3.75rem_1rem] items-center gap-x-2';

const traceLogGridClass = cn(
    'grid grid-cols-[4.5rem_clamp(10rem,40%,32rem)_minmax(0,1fr)_3.75rem_1rem] items-center gap-x-2',
    '@max-2xl/activity-log:grid-cols-[3.75rem_minmax(0,1fr)_3rem_1rem]'
);

export type TraceLayout = 'log' | 'trace';

const TraceLayoutContext = React.createContext<TraceLayout>('trace');

export function TraceLayoutProvider({
    children,
    layout,
}: {
    children: React.ReactNode;
    layout: TraceLayout;
}) {
    return <TraceLayoutContext value={layout}>{children}</TraceLayoutContext>;
}

export function useTraceLayout(): TraceLayout {
    return React.use(TraceLayoutContext);
}

export const traceTextInset = `calc(var(--trace-lead, 0rem) + ${tracePad} + var(--trace-indent, 0rem) + var(--spacing) * 5.5)`;

export { barTone } from './turn-trace-track.tsx';

export type TraceBarKind = TraceKind;

export interface TraceBar {
    readonly kind: TraceBarKind;
    readonly lane?: TurnTraceLane | null;
    readonly status: TurnTraceStatus;
    readonly timing: TurnTraceTiming;
}

export interface TraceCellsProps {
    readonly bars: readonly TraceBar[];
    readonly line: React.ReactNode;
    readonly slot?: React.ReactNode;
    readonly timing?: TurnTraceTiming | null;
    readonly tone?: TraceRowTone;
}

export type TraceRowTone = 'danger' | 'default';

export function traceRowClass(
    tone: TraceRowTone = 'default',
    layout: TraceLayout = 'trace'
): string {
    return cn(
        layout === 'log' ? traceLogGridClass : traceGridClass,
        'min-h-8 w-full cursor-default text-start text-sm',
        layout === 'log' ? 'px-(--trace-pad)' : 'rounded-lg px-2',
        tone === 'danger'
            ? 'bg-trace-row-danger bg-[linear-gradient(var(--trace-row-lift),var(--trace-row-lift)),linear-gradient(var(--trace-turn-lift),var(--trace-turn-lift))] [--trace-ring:var(--trace-row-danger)]'
            : 'bg-[linear-gradient(var(--trace-row-lift),var(--trace-row-lift))]'
    );
}

export const traceRowHoverClass = 'hover:[--trace-row-lift:var(--trace-row-highlight)]';

export function traceTurnClass(isHighlighted: boolean): string {
    return cn(
        'bg-[linear-gradient(var(--trace-turn-lift),var(--trace-turn-lift))]',
        isHighlighted && '[--trace-turn-lift:var(--trace-row-highlight)]'
    );
}

export function TraceCells({ bars, line, slot, timing = null, tone = 'default' }: TraceCellsProps) {
    const layout = useTraceLayout();
    return (
        <>
            {layout === 'log' ? <TraceTime timing={timing} /> : null}
            <span
                className="flex min-w-0 items-center gap-2"
                data-trace-cell="label"
                style={{ paddingInlineStart: 'var(--trace-indent, 0rem)' }}
            >
                {line}
                <TraceLeader layout={layout} tone={tone} />
            </span>
            <TraceTrack bars={bars} layout={layout} tone={tone} />
            <TraceDuration timing={timing} />
            <span className="flex size-4 items-center justify-center" data-trace-cell="slot">
                {slot}
            </span>
        </>
    );
}

export function TraceBody({ children }: { children: React.ReactNode }) {
    const layout = useTraceLayout();
    const style = useTraceDepthStyle();
    if (layout === 'trace') {
        return (
            <div
                className="grid min-w-0 gap-2 pe-2.5 pt-1 pb-2"
                data-trace-body
                style={{ ...style, paddingInlineStart: traceTextInset }}
            >
                {children}
            </div>
        );
    }
    return (
        <div className={cn(traceLogGridClass, 'px-(--trace-pad)')} data-trace-body style={style}>
            <div
                className="col-span-2 grid min-w-0 gap-2 pe-2 pt-1 pb-2 @max-2xl/activity-log:col-span-full"
                style={{ paddingInlineStart: traceLogTextInset }}
            >
                {children}
            </div>
            <TraceLane />
        </div>
    );
}

const traceLogTextInset =
    'calc(var(--trace-lead, 0rem) + var(--trace-indent, 0rem) + var(--spacing) * 5.5)';

function TraceLeader({ layout, tone }: { layout: TraceLayout; tone: TraceRowTone }) {
    return (
        <span
            aria-hidden
            className={cn(
                'h-0 min-w-0 flex-1 border-t border-dotted',
                '-me-2',
                layout === 'log' && '@max-2xl/activity-log:me-0',
                tone === 'danger' ? 'border-trace-leader-danger' : 'border-border'
            )}
            data-trace-leader
        />
    );
}

function TraceTime({ timing }: { timing: TurnTraceTiming | null }) {
    return (
        <span
            className="text-muted text-sm whitespace-nowrap tabular-nums"
            data-duration-ms={timing?.durationMs ?? undefined}
            data-offset-ms={timing?.offsetMs}
            data-trace-cell="time"
        >
            {timing ? formatTraceOffset(timing.offsetMs) : null}
        </span>
    );
}

function formatTraceOffset(offsetMs: number): string {
    const seconds = offsetMs / 1000;
    if (seconds < 10) {
        return `+${seconds.toFixed(1)}s`;
    }
    if (seconds < 60) {
        return `+${Math.round(seconds)}s`;
    }
    const minutes = Math.floor(seconds / 60);
    const rest = Math.round(seconds % 60);
    return rest === 0 ? `+${minutes}m` : `+${minutes}m ${rest}s`;
}

function TraceDuration({ timing }: { timing: TurnTraceTiming | null }) {
    const duration = timing
        ? formatTraceDuration(timing.durationMs, { isRunning: timing.isRunning })
        : null;
    return (
        <span
            className="text-muted text-end text-sm whitespace-nowrap tabular-nums"
            data-trace-cell="duration"
        >
            {duration}
        </span>
    );
}
