import type { MessageCause } from '@haus/api';
import type * as React from 'react';
import { CursorHoverCard } from '../../../components/ui/cursor-hover-card.tsx';
import { formatRelativeTime } from '../../../lib/format.ts';
import { AgentProfileLink } from '../../members/agent-profile-link.tsx';
import {
    ReferencePreviewHeader,
    ReferencePreviewText,
} from '../../mentions/reference-preview-header.tsx';
import { AutomationKeycap, causeKeycapMark } from './automation-keycap.tsx';
import {
    messageCauseAttributionNote,
    messageCauseDescription,
    messageCauseHoverFacts,
    messageCauseInstruction,
} from './automation-presentation.ts';

export function MessageCauseAvatarBadge({
    cause,
    children,
}: {
    cause: MessageCause;
    children: React.ReactNode;
}) {
    const mark = <AutomationKeycap mark={causeKeycapMark(cause)} size={causeMarkSize} />;
    const label =
        causeKeycapMark(cause).kind === 'insight'
            ? 'Background insight'
            : `${automationLabel[cause.kind]}: ${cause.title}`;

    return (
        <span className="relative inline-flex" data-message-cause="">
            {children}
            <span className="bg-background absolute -right-1.5 -bottom-1.5 flex rounded-md p-0.5">
                <CursorHoverCard
                    className="w-fit max-w-72"
                    content={<MessageCauseHoverContent cause={cause} />}
                    triggerClassName="flex"
                >
                    {cause.live ? (
                        <AgentProfileLink
                            agentId={cause.ownerAgentId}
                            aria-label={`Open ${label}`}
                            className="flex cursor-(--cursor-interactive)"
                            data-testid="message-cause-line"
                            drill="automations"
                        >
                            {mark}
                        </AgentProfileLink>
                    ) : (
                        <span
                            aria-label={label}
                            className="flex"
                            data-testid="message-cause-line"
                            role="img"
                        >
                            {mark}
                        </span>
                    )}
                </CursorHoverCard>
            </span>
        </span>
    );
}

const causeMarkSize = 18;

const automationLabel = {
    reminder: 'Reminder',
    trigger: 'Trigger',
} as const satisfies Record<MessageCause['kind'], string>;

export function MessageCauseHoverContent({ cause }: { cause: MessageCause }) {
    const mark = causeKeycapMark(cause);
    if (mark.kind === 'insight') {
        return (
            <ReferencePreviewHeader
                mark={<AutomationKeycap mark={mark} size={16} />}
                meta={formatRelativeTime(cause.firedAt)}
                title="Background insight"
            >
                <ReferencePreviewText>
                    This came up during a background review of mail and calendar changes.
                </ReferencePreviewText>
            </ReferencePreviewHeader>
        );
    }
    const attributionNote = messageCauseAttributionNote(cause);
    const description = messageCauseDescription(cause);
    const instruction = messageCauseInstruction(cause);

    return (
        <ReferencePreviewHeader
            mark={<AutomationKeycap mark={causeKeycapMark(cause)} size={16} />}
            meta={cause.kind === 'reminder' ? null : cause.summary}
            title={cause.title}
        >
            {description ? (
                <ReferencePreviewText className="line-clamp-4" tone="foreground">
                    {description}
                </ReferencePreviewText>
            ) : null}
            {cause.kind === 'reminder' ? (
                <ReferencePreviewText>{cause.summary}</ReferencePreviewText>
            ) : null}
            <ReferencePreviewText>{messageCauseHoverFacts(cause).join(' · ')}</ReferencePreviewText>
            {instruction ? (
                <ReferencePreviewText className="line-clamp-2" tone="foreground">
                    {instruction}
                </ReferencePreviewText>
            ) : null}
            {attributionNote ? (
                <ReferencePreviewText>{attributionNote}</ReferencePreviewText>
            ) : null}
        </ReferencePreviewHeader>
    );
}
