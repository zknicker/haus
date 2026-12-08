import { TextShimmer } from '@heroui-pro/react';
import { Disclosure } from '@heroui/react';
import type { IconSvgElement } from '@hugeicons/react';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { useTraceDepthStyle } from './turn-trace-depth.tsx';
import {
    TraceCells,
    type TraceCellsProps,
    traceRowClass,
    traceRowHoverClass,
    useTraceLayout,
} from './turn-trace-grid.tsx';
import type { TraceIconTone } from './turn-trace-icons.ts';
import { traceKindText } from './turn-trace-kind.ts';

export function TraceRow(props: TraceCellsProps) {
    const layout = useTraceLayout();
    return (
        <div
            className={cn(
                traceRowClass(props.tone, layout),
                layout === 'log' && traceRowHoverClass
            )}
            data-trace-row
            style={useTraceDepthStyle()}
        >
            <TraceCells {...props} />
        </div>
    );
}

export function TraceDisclosure({
    children,
    ...cells
}: Omit<TraceCellsProps, 'slot'> & { children: React.ReactNode }) {
    const [expanded, setExpanded] = React.useState(false);
    const [opened, setOpened] = React.useState(false);
    const layout = useTraceLayout();

    return (
        <Disclosure
            isExpanded={expanded}
            onExpandedChange={(next) => {
                setExpanded(next);
                if (next) {
                    setOpened(true);
                }
            }}
        >
            <Disclosure.Heading>
                <Disclosure.Trigger
                    className={cn(traceRowClass(cells.tone, layout), traceRowHoverClass)}
                    data-trace-row
                    style={useTraceDepthStyle()}
                >
                    <TraceCells {...cells} slot={<Disclosure.Indicator />} />
                </Disclosure.Trigger>
            </Disclosure.Heading>
            <Disclosure.Content>{opened ? children : null}</Disclosure.Content>
        </Disclosure>
    );
}

export function TraceLine({
    alert,
    detail,
    icon,
    isQuiet = false,
    isRunning = false,
    label,
    meta,
    tone = 'muted',
}: {
    alert?: string | null;
    detail?: string | null;
    icon: IconSvgElement;
    isQuiet?: boolean;
    isRunning?: boolean;
    label: string;
    meta?: React.ReactNode;
    tone?: TraceIconTone;
}) {
    const text = (
        <span
            className={cn(
                'min-w-0 truncate',
                detail && 'max-w-full shrink-0',
                !(isRunning || isQuiet) && 'text-foreground',
                isQuiet && !isRunning && 'text-muted'
            )}
        >
            {label}
        </span>
    );
    return (
        <>
            <Icon className={cn('size-3.5 shrink-0', iconInk(tone))} icon={icon} />
            {isRunning ? <TextShimmer className="min-w-0 truncate">{text}</TextShimmer> : text}
            {detail ? (
                <span className="text-muted min-w-0 shrink-[4] truncate">{detail}</span>
            ) : null}
            {meta ? (
                <span className="text-muted min-w-0 shrink-[8] truncate tabular-nums">{meta}</span>
            ) : null}
            {alert ? <span className="text-danger shrink-0 tabular-nums">{alert}</span> : null}
        </>
    );
}

function iconInk(tone: TraceIconTone): string {
    switch (tone) {
        case 'danger':
            return 'text-danger';
        case 'warning':
            return 'text-warning';
        case 'muted':
            return 'text-muted';
        default:
            return traceKindText[tone];
    }
}
