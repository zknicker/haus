import { CodeBlock } from '@heroui-pro/react/code-block';
import { Button } from '@heroui/react';
import * as React from 'react';
import { MicroLabel } from '../../components/micro-label.tsx';
import { cn } from '../../lib/utils.ts';
import { formatTraceFold } from './turn-trace-fold.ts';
import { clampTraceText } from './turn-trace-values.ts';

export function TraceSection({
    children,
    copy,
    label,
}: {
    children: React.ReactNode;
    copy: string;
    label: string;
}) {
    const [isExpanded, setExpanded] = React.useState(false);
    const { overflows, ref } = useOverflow<HTMLDivElement>(isExpanded);
    const bodyId = React.useId();

    return (
        <CodeBlock className="code-block--compact min-w-0" data-trace-section={label}>
            <CodeBlock.Header>
                <MicroLabel>{label}</MicroLabel>
                <CodeBlock.CopyButton aria-label={`Copy ${label.toLowerCase()}`} code={copy} />
            </CodeBlock.Header>
            <div
                className={cn(
                    'min-w-0 cursor-text px-3 pb-2',
                    !isExpanded && 'max-h-40 overflow-hidden',
                    !isExpanded && overflows && 'mask-b-from-[calc(100%-2.5rem)] mask-b-to-100%'
                )}
                data-selectable-text=""
                id={bodyId}
                ref={ref}
            >
                {children}
            </div>
            {overflows ? (
                <TraceFoldButton
                    controls={bodyId}
                    hiddenLines={null}
                    isExpanded={isExpanded}
                    onToggle={() => setExpanded((current) => !current)}
                />
            ) : null}
        </CodeBlock>
    );
}

export function TraceFoldButton({
    controls,
    hiddenLines,
    isExpanded,
    onToggle,
}: {
    controls: string;
    hiddenLines: number | null;
    isExpanded: boolean;
    onToggle: () => void;
}) {
    return (
        <div className="code-block__fold">
            <Button
                aria-controls={controls}
                aria-expanded={isExpanded}
                onPress={onToggle}
                size="sm"
                variant="ghost"
            >
                {formatTraceFold(hiddenLines, isExpanded)}
            </Button>
        </div>
    );
}

export function TurnTraceFacts({ children }: { children: React.ReactNode }) {
    return (
        <dl className="grid min-w-0 grid-cols-[auto_minmax(0,1fr)] items-baseline gap-x-3 gap-y-1">
            {children}
        </dl>
    );
}

export function TurnTraceFact({ label, value }: { label: string; value: string }) {
    return (
        <>
            <dt>
                <MicroLabel>{label}</MicroLabel>
            </dt>
            <dd
                className="text-foreground min-w-0 truncate font-mono text-xs"
                data-selectable-text=""
            >
                {value}
            </dd>
        </>
    );
}

export function TurnTraceNote({ children }: { children: React.ReactNode }) {
    return <p className="text-muted px-2 text-sm">{children}</p>;
}

export function TurnTraceProse({ text }: { text: string }) {
    const [expanded, setExpanded] = React.useState(false);
    const bodyId = React.useId();
    const { text: shown } = clampTraceText(text);
    const foldable = shown.length > proseFoldChars || shown.split('\n').length > proseFoldLines;

    return (
        <div className="grid w-full min-w-0 justify-items-start gap-1">
            <p
                className={cn(
                    'text-muted max-w-prose text-sm break-words whitespace-pre-wrap',
                    foldable && !expanded && 'line-clamp-3'
                )}
                data-selectable-text=""
                id={bodyId}
            >
                {shown}
            </p>
            {foldable ? (
                <Button
                    aria-controls={bodyId}
                    aria-expanded={expanded}
                    onPress={() => setExpanded((current) => !current)}
                    size="sm"
                    variant="ghost"
                >
                    {expanded ? 'Show less' : 'Show more'}
                </Button>
            ) : null}
        </div>
    );
}

const proseFoldChars = 240;
const proseFoldLines = 3;

function useOverflow<T extends HTMLElement>(isExpanded: boolean) {
    const ref = React.useRef<T>(null);
    const [overflows, setOverflows] = React.useState(false);
    React.useLayoutEffect(() => {
        const element = ref.current;
        if (!element || isExpanded) {
            return;
        }
        const measure = () => setOverflows(element.scrollHeight > element.clientHeight + 1);
        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);
        if (element.firstElementChild) {
            observer.observe(element.firstElementChild);
        }
        return () => observer.disconnect();
    }, [isExpanded]);
    return { overflows, ref };
}
