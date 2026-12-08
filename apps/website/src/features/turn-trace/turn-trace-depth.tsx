import * as React from 'react';
import { cn } from '../../lib/utils.ts';

export const tracePad = 'var(--trace-pad, calc(var(--spacing) * 2))';

const traceIndentRem = 0.75;

const traceBranchIndentRem = 1.25;

interface TraceDepth {
    readonly depth: number;
    readonly indentRem: number;
    readonly isBranch: boolean;
    readonly opensBranch: boolean;
}

const TraceDepthContext = React.createContext<TraceDepth>({
    depth: 0,
    indentRem: 0,
    isBranch: false,
    opensBranch: false,
});

export function TraceNested({ children }: { children: React.ReactNode }) {
    const parent = React.use(TraceDepthContext);
    const next: TraceDepth = {
        depth: parent.depth + 1,
        indentRem: parent.indentRem + (parent.opensBranch ? traceBranchIndentRem : traceIndentRem),
        isBranch: parent.opensBranch,
        opensBranch: false,
    };
    return <TraceDepthContext value={next}>{children}</TraceDepthContext>;
}

export function useTraceDepthStyle(): React.CSSProperties {
    const { depth, indentRem } = React.use(TraceDepthContext);
    return { '--trace-depth': depth, '--trace-indent': `${indentRem}rem` } as React.CSSProperties;
}

export function TraceGroup({ children }: { children: React.ReactNode }) {
    const depth = React.use(TraceDepthContext);
    const branch = React.useMemo(() => ({ ...depth, opensBranch: true }), [depth]);
    return (
        <div className="min-w-0" data-trace-group>
            <TraceDepthContext value={branch}>{children}</TraceDepthContext>
        </div>
    );
}

export const traceBranchClass = 'relative min-w-0';

export function TraceElbow({ at }: { at: 'line' | 'pass' | 'row' }) {
    const { isBranch } = React.use(TraceDepthContext);
    const style = useTraceDepthStyle();
    if (at === 'row' && !isBranch) {
        return null;
    }
    const rail = traceElbowRail[at];
    const line = at === 'pass' ? null : traceElbowLine[at];
    return (
        <>
            <span
                aria-hidden
                className={cn(
                    'bg-separator pointer-events-none absolute w-px',
                    traceElbowRun[at],
                    line && '[:last-child>&]:hidden'
                )}
                data-trace-rail={at}
                style={{ ...style, insetInlineStart: rail }}
            />
            {line ? (
                <span
                    aria-hidden
                    className={cn(
                        'border-separator pointer-events-none absolute top-0 box-content border-b',
                        'start-[calc(var(--trace-rail)+1px)] w-(--trace-arm)',
                        '[:last-child>&]:start-(--trace-rail) [:last-child>&]:border-s',
                        line.className
                    )}
                    data-trace-elbow
                    style={
                        {
                            ...style,
                            '--trace-arm': line.arm,
                            '--trace-rail': rail,
                        } as React.CSSProperties
                    }
                />
            ) : null}
        </>
    );
}

const traceElbowRail = {
    line: 'calc(var(--spacing) * -3.75 - 0.5px)',
    pass: `calc(var(--trace-lead, 0rem) + ${tracePad} + var(--trace-indent) + var(--spacing) * 1.75 - 0.5px)`,
    row: `calc(var(--trace-lead, 0rem) + ${tracePad} + var(--trace-indent) - ${traceBranchIndentRem}rem + var(--spacing) * 1.75 - 0.5px)`,
};

const traceElbowLine = {
    line: {
        arm: 'calc(var(--spacing) * 3 - 0.5px)',
        className:
            'h-[calc(0.5lh-0.5px)] [:first-child>&]:-top-1 [:first-child>&]:h-[calc(0.5lh-0.5px+var(--spacing))]',
    },
    row: {
        arm: `calc(${traceBranchIndentRem}rem - var(--spacing) * 2.5 - 0.5px)`,
        className: 'h-[calc(var(--spacing)*4-0.5px)]',
    },
};

const traceElbowRun = {
    line: 'top-0 -bottom-0.5 [:first-child>&]:-top-1',
    pass: 'top-0 bottom-0',
    row: 'top-0 -bottom-px',
};
