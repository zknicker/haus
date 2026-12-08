import { ChatTool, ChatToolGroup } from '@heroui-pro/react/chat-tool';
import * as React from 'react';
import { ReferenceMarkdown } from '../../mentions/reference-markdown.tsx';
import { hasCallBody, TurnTraceCallBody } from '../../turn-trace/turn-trace-call-body.tsx';
import {
    type RunGroupStep,
    type RunReasoningStep,
    type RunStep,
    type RunToolStep,
    toolPartState,
} from './run-steps-model.ts';

export function RunStepItem({ isActive, step }: { isActive: boolean; step: RunStep }) {
    switch (step.kind) {
        case 'tool':
            return <RunToolItem isActive={isActive} step={step} />;
        case 'group':
            return <RunGroupItem isActive={isActive} step={step} />;
        default:
            return <RunReasoningItem isActive={isActive} step={step} />;
    }
}

function RunToolItem({ isActive, step }: { isActive: boolean; step: RunToolStep }) {
    const isExpandable = hasCallBody(step.tool);
    const disclosure = useOpenedOnce();
    return (
        <ChatTool
            active={isActive}
            data-step-status={step.status}
            isExpandable={isExpandable}
            isExpanded={disclosure.isExpanded}
            onExpandedChange={disclosure.onExpandedChange}
            state={toolPartState(step.status)}
        >
            <StepTrigger detail={step.detail} step={step} />
            {isExpandable ? (
                <ChatTool.Content>
                    {disclosure.opened ? <TurnTraceCallBody tool={step.tool} /> : null}
                </ChatTool.Content>
            ) : null}
        </ChatTool>
    );
}

function RunGroupItem({ isActive, step }: { isActive: boolean; step: RunGroupStep }) {
    return (
        <ChatToolGroup active={isActive} data-step-status={step.status} defaultExpanded={false}>
            <ChatToolGroup.Trigger>
                <StepText durationLabel={step.durationLabel} label={step.label} />
            </ChatToolGroup.Trigger>
            <ChatToolGroup.Content>
                {step.members.map((member) => (
                    <RunStepItem isActive={false} key={member.key} step={member} />
                ))}
            </ChatToolGroup.Content>
        </ChatToolGroup>
    );
}

function RunReasoningItem({ isActive, step }: { isActive: boolean; step: RunReasoningStep }) {
    const disclosure = useOpenedOnce();
    return (
        <ChatTool
            active={isActive}
            data-step-status={step.status}
            isExpandable={step.body !== null}
            isExpanded={disclosure.isExpanded}
            onExpandedChange={disclosure.onExpandedChange}
            state={toolPartState(step.status)}
        >
            <StepTrigger detail={null} step={step} />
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

function useOpenedOnce() {
    const [state, setState] = React.useState({ isExpanded: false, opened: false });
    const onExpandedChange = React.useCallback(
        (isExpanded: boolean) =>
            setState((current) => ({ isExpanded, opened: current.opened || isExpanded })),
        []
    );
    return { ...state, onExpandedChange };
}

function StepTrigger({ detail, step }: { detail: string | null; step: RunStep }) {
    return (
        <ChatTool.Trigger>
            <ChatTool.StatusIcon />
            <StepText detail={detail} durationLabel={step.durationLabel} label={step.label} />
        </ChatTool.Trigger>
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
