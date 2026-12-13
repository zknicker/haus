import {
    BrainIcon,
    Cancel01Icon,
    Message01Icon,
    PackageIcon,
    ToolsIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type { HugeiconsIconProps } from '@hugeicons/react';
import * as React from 'react';
import { AccessEventLogEntry } from '../sessions/log/event-entry/access-entry.tsx';
import { ArtifactLogEntry } from '../sessions/log/event-entry/artifact-entry.tsx';
import { DeliveryLogEntry } from '../sessions/log/event-entry/delivery-entry.tsx';
import type { TranscriptRow } from './chat-transcript-model.ts';
import {
    getRuntimeNoticeSummary,
    RuntimeNoticeLabel,
    type RuntimeNoticeRow,
} from './runtime-notice-drawer.tsx';
import { ThinkingStep, ThinkingStepDetails } from './thinking-steps.tsx';

export { SessionNoticeDrawer } from './runtime-notice-drawer.tsx';

type StepIcon = HugeiconsIconProps['icon'];

export function RuntimeNoticeEntry({ row }: { row: RuntimeNoticeRow }) {
    const [isOpen, setIsOpen] = React.useState(false);
    const summary = getRuntimeNoticeSummary(row);

    return (
        <div className="relative flex w-full justify-center px-3 py-1">
            <div className="w-fit max-w-[min(80%,52rem)] min-w-0">
                <ThinkingStep
                    className="-ml-2.5 [&>div]:gap-1.5"
                    icon={summary.icon}
                    index={0}
                    isLast
                    label={
                        <RuntimeNoticeLabel
                            isOpen={isOpen}
                            onOpenChange={setIsOpen}
                            row={row}
                            summary={summary}
                        />
                    }
                />
            </div>
        </div>
    );
}

export function SystemStep({
    animateEnter,
    currentSessionKey,
    index,
    isLast,
    row,
}: {
    animateEnter?: boolean;
    currentSessionKey?: string | null;
    index: number;
    isLast: boolean;
    row: Extract<TranscriptRow, { kind: 'system' }>;
}) {
    const body = getSystemBody({ currentSessionKey, row });
    const summary = getSystemSummary(row);

    return (
        <ThinkingStep
            animateEnter={animateEnter}
            description={summary.description}
            icon={summary.icon}
            index={index}
            isLast={isLast}
            label={summary.label}
            showIcon={summary.showIcon}
        >
            {body ? <ThinkingStepDetails summary="Details">{body}</ThinkingStepDetails> : null}
        </ThinkingStep>
    );
}

export function getSystemBody({
    currentSessionKey,
    row,
}: {
    currentSessionKey?: string | null;
    row: Extract<TranscriptRow, { kind: 'system' }>;
}) {
    switch (row.systemKind) {
        case 'accessEvent':
            return <AccessEventLogEntry entry={row} />;
        case 'artifact':
            return <ArtifactLogEntry entry={row} />;
        case 'delivery':
            return (
                <DeliveryLogEntry
                    currentSessionKey={currentSessionKey ?? row.delivery.parentSessionKey}
                    delivery={row.delivery}
                />
            );
        case 'runtimeNotice':
            return null;
        case 'thinking':
            return null;
        case 'turnStatus':
            return null;
    }
}

export const getSystemSummary: (row: Extract<TranscriptRow, { kind: 'system' }>) => {
    description?: string;
    icon: StepIcon;
    label: string;
    showIcon?: boolean;
} = (row) => {
    switch (row.systemKind) {
        case 'accessEvent':
            return { icon: ToolsIcon, label: 'Checked access' } satisfies {
                description?: string;
                icon: StepIcon;
                label: string;
                showIcon?: boolean;
            };
        case 'artifact':
            return { icon: PackageIcon, label: 'Captured output' } satisfies {
                description?: string;
                icon: StepIcon;
                label: string;
                showIcon?: boolean;
            };
        case 'delivery':
            return { icon: Message01Icon, label: 'Delivered update' } satisfies {
                description?: string;
                icon: StepIcon;
                label: string;
                showIcon?: boolean;
            };
        case 'runtimeNotice': {
            const summary = getRuntimeNoticeSummary(row);
            return {
                description: summary.description,
                icon: summary.icon,
                label: summary.label,
            } satisfies {
                description?: string;
                icon: StepIcon;
                label: string;
                showIcon?: boolean;
            };
        }
        case 'thinking':
            return {
                ...parseThinkingSummary(row.thinking.text),
                icon: BrainIcon,
                showIcon: false,
            } satisfies {
                description?: string;
                icon: StepIcon;
                label: string;
                showIcon?: boolean;
            };
        case 'turnStatus':
            return {
                icon: Cancel01Icon,
                label: row.turnStatus.text,
            } satisfies {
                description?: string;
                icon: StepIcon;
                label: string;
                showIcon?: boolean;
            };
    }
};

export function parseThinkingSummary(text: string) {
    const trimmed = text.trim();
    const titleMatch = /^\*\*([^*\n][^*\n]*?)\*\*\s*([\s\S]*)$/u.exec(trimmed);

    if (!titleMatch) {
        return {
            description: trimmed || undefined,
            label: 'Thinking',
        } satisfies {
            description?: string;
            label: string;
        };
    }

    const label = titleMatch[1]?.trim();
    const description = titleMatch[2]?.trim();

    return {
        description: description || undefined,
        label: label || 'Thinking',
    } satisfies {
        description?: string;
        label: string;
    };
}
