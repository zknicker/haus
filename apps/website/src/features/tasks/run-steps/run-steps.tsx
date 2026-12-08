import { ChainOfThought, Reasoning, TextShimmer } from '@heroui-pro/react';
import { Icon } from '../../../components/ui/icon.tsx';
import { LoadingMark } from '../../../components/ui/loading-mark.tsx';
import { cn } from '../../../lib/utils.ts';
import { RunStepItem } from './run-step-item.tsx';
import { reasoningStatus, stepChainStatus, stepIcon } from './run-step-mark.ts';
import type { RunStep } from './run-steps-model.ts';
import { describeWork, readWorkText, type WorkSummary } from './work-summary.ts';

export function RunSteps({
    expanded,
    onExpandedChange,
    revealKey = null,
    steps,
    summary,
}: {
    expanded: boolean;
    onExpandedChange: (expanded: boolean) => void;
    revealKey?: string | null;
    steps: readonly RunStep[] | null;
    summary: WorkSummary;
}) {
    const running = summary.phase === 'running';
    const frame = cn(
        'run-steps min-w-0',
        expanded ? 'w-full max-w-(--chat-card-width)' : 'w-fit max-w-full'
    );
    const line = describeWork(summary);
    if (summary.workCount === 0 && !running) {
        return (
            <div className={frame} data-run-phase={summary.phase}>
                <p className="text-muted min-w-0 truncate tabular-nums">{readWorkText(line)}</p>
            </div>
        );
    }
    return (
        <div className={frame} data-run-phase={summary.phase}>
            <Reasoning
                autoExpand={false}
                duration={line.duration ?? undefined}
                isExpanded={expanded}
                onExpandedChange={onExpandedChange}
                status={reasoningStatus(summary.phase)}
            >
                <Reasoning.Trigger>
                    <Reasoning.Label className="tabular-nums">
                        {running ? <TextShimmer>{line.lead}</TextShimmer> : line.lead}
                        {line.duration ? (
                            <>
                                {' '}
                                <Reasoning.Duration />
                            </>
                        ) : null}
                        {line.counts ? ` · ${line.counts}` : null}
                    </Reasoning.Label>
                    <Reasoning.Indicator />
                </Reasoning.Trigger>
                <Reasoning.Content>
                    {steps ? (
                        <ChainOfThought>
                            {steps.map((step) => (
                                <ChainOfThought.Step
                                    indicator={<Icon icon={stepIcon(step)} />}
                                    key={step.key}
                                    status={stepChainStatus(step, summary.phase)}
                                >
                                    <RunStepItem revealed={step.key === revealKey} step={step} />
                                </ChainOfThought.Step>
                            ))}
                        </ChainOfThought>
                    ) : (
                        <LoadingMark aria-label="Loading steps" />
                    )}
                </Reasoning.Content>
            </Reasoning>
        </div>
    );
}
