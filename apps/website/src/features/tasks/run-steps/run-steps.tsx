import { ChainOfThought, ChatLoader } from '@heroui-pro/react';
import { CancelCircleIcon, StopCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../../components/ui/icon.tsx';
import { cn } from '../../../lib/utils.ts';
import { RunStepItem } from './run-step-item.tsx';
import type { RunStep, RunStepsHeader } from './run-steps-model.ts';

export function RunSteps({
    activeKey = null,
    expanded,
    header,
    onExpandedChange,
    steps,
}: {
    activeKey?: string | null;
    expanded: boolean;
    header: RunStepsHeader;
    onExpandedChange: (expanded: boolean) => void;
    steps: readonly RunStep[] | null;
}) {
    const open = expanded || header.phase === 'running';
    const frame = cn('min-w-0', open ? 'w-full max-w-(--chat-card-width)' : 'w-fit max-w-full');
    if (header.stepCount === 0 && header.phase !== 'running') {
        return (
            <div className={frame} data-run-phase={header.phase}>
                <p className="text-muted flex min-w-0 items-center gap-2 text-sm">
                    <RunSummary header={header} />
                </p>
            </div>
        );
    }
    return (
        <div className={frame} data-run-phase={header.phase}>
            <ChainOfThought
                isExpanded={expanded}
                isStreaming={header.phase === 'running'}
                onExpandedChange={onExpandedChange}
            >
                <ChainOfThought.Trigger>
                    <RunSummary header={header} />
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

function RunSummary({ header }: { header: RunStepsHeader }) {
    const failed = header.phase === 'failed' && header.summary.startsWith('Failed');
    const rest = failed ? header.summary.slice('Failed'.length) : header.summary;
    const worked = header.phase === 'completed' && header.durationLabel !== null;
    const duration = header.durationLabel && !worked ? ` · ${header.durationLabel}` : '';
    const lead = worked ? `Worked for ${header.durationLabel} · ` : '';
    return (
        <>
            {failed ? (
                <Icon className="text-danger size-3.5 shrink-0" icon={CancelCircleIcon} />
            ) : null}
            {header.phase === 'interrupted' ? (
                <Icon className="size-3.5 shrink-0" icon={StopCircleIcon} />
            ) : null}
            <span className="min-w-0 truncate tabular-nums">
                {failed ? <span className="text-danger">Failed</span> : null}
                {`${lead}${rest}${duration}`}
            </span>
        </>
    );
}
