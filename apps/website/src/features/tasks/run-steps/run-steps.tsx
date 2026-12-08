import { ChainOfThought, ChatLoader } from '@heroui-pro/react';
import { Spinner } from '@heroui/react';
import { CancelCircleIcon, StopCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { cn } from '../../../lib/utils.ts';
import { RunStepItem } from './run-step-item.tsx';
import type { RunStep } from './run-steps-model.ts';
import { describeWork, type WorkLine, type WorkSummary } from './work-summary.ts';

export function RunSteps({
    activeKey = null,
    expanded,
    onExpandedChange,
    steps,
    summary,
}: {
    activeKey?: string | null;
    expanded: boolean;
    onExpandedChange: (expanded: boolean) => void;
    steps: readonly RunStep[] | null;
    summary: WorkSummary;
}) {
    const running = summary.phase === 'running';
    const frame = cn('min-w-0', expanded ? 'w-full max-w-(--chat-card-width)' : 'w-fit max-w-full');
    const line = describeWork(summary);
    if (summary.workCount === 0 && !running) {
        return (
            <div className={frame} data-run-phase={summary.phase}>
                <p className="text-muted flex min-w-0 items-center gap-2 text-sm">
                    <WorkRow line={line} summary={summary} />
                </p>
            </div>
        );
    }
    return (
        <div className={frame} data-run-phase={summary.phase}>
            <ChainOfThought
                isExpanded={expanded}
                isStreaming={running}
                onExpandedChange={onExpandedChange}
            >
                <ChainOfThought.Trigger>
                    <WorkRow line={line} summary={summary} />
                </ChainOfThought.Trigger>
                <ChainOfThought.Content>
                    {steps ? (
                        <ChainOfThought.Steps>
                            {steps.map((step) => (
                                <ChainOfThought.Step key={step.key}>
                                    <RunStepItem isActive={step.key === activeKey} step={step} />
                                </ChainOfThought.Step>
                            ))}
                        </ChainOfThought.Steps>
                    ) : (
                        <ChatLoader.Dots label="Loading steps" size="sm" />
                    )}
                </ChainOfThought.Content>
            </ChainOfThought>
        </div>
    );
}

function WorkRow({ line, summary }: { line: WorkLine; summary: WorkSummary }) {
    const rest = line.failed ? line.text.slice('Failed'.length) : line.text;
    return (
        <>
            {summary.phase === 'running' ? (
                <Spinner aria-hidden="true" color="current" size="sm" />
            ) : null}
            {line.failed ? (
                <Icon className="text-danger size-3.5 shrink-0" icon={CancelCircleIcon} />
            ) : null}
            {summary.phase === 'interrupted' ? (
                <Icon className="size-3.5 shrink-0" icon={StopCircleIcon} />
            ) : null}
            <span className="min-w-0 truncate tabular-nums">
                {line.failed ? <span className="text-danger">Failed</span> : null}
                {rest}
                {line.note ? (
                    <span className={line.noteTone === 'danger' ? 'text-danger' : 'text-muted'}>
                        {` · ${line.note}`}
                    </span>
                ) : null}
            </span>
        </>
    );
}
