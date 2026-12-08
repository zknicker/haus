import { ChatTool, ChatToolGroup } from '@heroui-pro/react/chat-tool';
import { CancelCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { cn } from '../../../lib/utils.ts';
import { ReferenceMarkdown } from '../../mentions/reference-markdown.tsx';
import { hasCallBody, TurnTraceCallBody } from '../../turn-trace/turn-trace-call-body.tsx';
import { stepIcon } from './run-step-mark.ts';
import {
    type RunGroupStep,
    type RunReasoningStep,
    type RunStep,
    type RunToolStep,
    toolPartState,
} from './run-steps-model.ts';

export function RunStepItem({
    nested = false,
    revealed = false,
    step,
}: {
    nested?: boolean;
    revealed?: boolean;
    step: RunStep;
}) {
    switch (step.kind) {
        case 'tool':
            return <RunToolItem nested={nested} revealed={revealed} step={step} />;
        case 'group':
            return <RunGroupItem nested={nested} revealed={revealed} step={step} />;
        default:
            return <RunReasoningItem nested={nested} revealed={revealed} step={step} />;
    }
}

function RunToolItem({
    nested,
    revealed,
    step,
}: {
    nested: boolean;
    revealed: boolean;
    step: RunToolStep;
}) {
    const isExpandable = hasCallBody(step.tool);
    const disclosure = useOpenedOnce(revealed && isExpandable);
    return (
        <ChatTool
            active={false}
            data-step-status={step.status}
            isExpandable={isExpandable}
            isExpanded={disclosure.isExpanded}
            onExpandedChange={disclosure.onExpandedChange}
            state={toolPartState(step.status)}
        >
            <StepTrigger detail={step.detail} nested={nested} step={step} />
            {isExpandable ? (
                <ChatTool.Content>
                    {disclosure.opened ? <TurnTraceCallBody tool={step.tool} /> : null}
                </ChatTool.Content>
            ) : null}
        </ChatTool>
    );
}

function RunGroupItem({
    nested,
    revealed,
    step,
}: {
    nested: boolean;
    revealed: boolean;
    step: RunGroupStep;
}) {
    const disclosure = useOpenedOnce(revealed);
    return (
        <ChatToolGroup
            active={false}
            data-step-status={step.status}
            isExpanded={disclosure.isExpanded}
            onExpandedChange={disclosure.onExpandedChange}
        >
            <ChatToolGroup.Trigger>
                {nested ? <NestedMark step={step} /> : null}
                <StepText durationLabel={step.durationLabel} label={step.label} />
            </ChatToolGroup.Trigger>
            <ChatToolGroup.Content>
                {step.members.map((member) => (
                    <RunStepItem
                        key={member.key}
                        nested
                        revealed={revealed && member.status === 'failed'}
                        step={member}
                    />
                ))}
            </ChatToolGroup.Content>
        </ChatToolGroup>
    );
}

function RunReasoningItem({
    nested,
    revealed,
    step,
}: {
    nested: boolean;
    revealed: boolean;
    step: RunReasoningStep;
}) {
    const disclosure = useOpenedOnce(revealed && step.body !== null);
    return (
        <ChatTool
            active={false}
            data-step-status={step.status}
            isExpandable={step.body !== null}
            isExpanded={disclosure.isExpanded}
            onExpandedChange={disclosure.onExpandedChange}
            state={toolPartState(step.status)}
        >
            <StepTrigger detail={null} nested={nested} step={step} />
            {step.body ? (
                <ChatTool.Content>
                    {disclosure.opened ? (
                        <ReferenceMarkdown
                            className="chat-markdown text-muted text-sm"
                            content={step.body}
                        />
                    ) : null}
                </ChatTool.Content>
            ) : null}
        </ChatTool>
    );
}

function useOpenedOnce(revealed: boolean) {
    const [state, setState] = React.useState({
        isExpanded: revealed,
        opened: revealed,
        revealed,
    });
    if (revealed !== state.revealed) {
        setState(revealed ? { isExpanded: true, opened: true, revealed } : { ...state, revealed });
    }
    const onExpandedChange = React.useCallback(
        (isExpanded: boolean) =>
            setState((current) => ({
                ...current,
                isExpanded,
                opened: current.opened || isExpanded,
            })),
        []
    );
    return { ...state, onExpandedChange };
}

function StepTrigger({
    detail,
    nested,
    step,
}: {
    detail: string | null;
    nested: boolean;
    step: RunStep;
}) {
    return (
        <ChatTool.Trigger>
            {nested ? <NestedMark step={step} /> : null}
            <StepText detail={detail} durationLabel={step.durationLabel} label={step.label} />
        </ChatTool.Trigger>
    );
}

function NestedMark({ step }: { step: RunStep }) {
    return (
        <Icon
            className={cn(
                'size-3.5 shrink-0',
                step.status === 'failed' ? 'text-danger' : 'text-muted'
            )}
            icon={step.status === 'failed' ? CancelCircleIcon : stepIcon(step)}
        />
    );
}

function StepText({
    detail = null,
    durationLabel,
    label,
}: {
    detail?: string | null;
    durationLabel: string | null;
    label: React.ReactNode;
}) {
    return (
        <>
            <span className="min-w-0 truncate">{label}</span>
            {detail ? (
                <span className="text-muted min-w-0 shrink-[4] truncate">{detail}</span>
            ) : null}
            {durationLabel ? (
                <span className="text-muted shrink-0 tabular-nums">{durationLabel}</span>
            ) : null}
        </>
    );
}
