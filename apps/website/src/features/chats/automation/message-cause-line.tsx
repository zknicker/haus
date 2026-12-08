import type { MessageCause } from '@haus/api';
import type * as React from 'react';
import { CursorHoverCard } from '../../../components/ui/cursor-hover-card.tsx';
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

/**
 * Why an Agent spoke, as a badge on its avatar's corner: the automation's
 * key, nothing else. A fire writes nothing to the transcript, so this is the
 * only chat-visible trace of a Trigger or Reminder going off. Hovering
 * previews the automation from the message's own `cause`; pressing opens the
 * owning Agent's Automations tab, the one place it is managed.
 *
 * The glyph and title are snapshotted onto the message, so the badge outlives
 * the automation; only the hover card's live facts and the way into
 * Automations go once it is archived.
 */
export function MessageCauseAvatarBadge({
    cause,
    children,
}: {
    cause: MessageCause;
    children: React.ReactNode;
}) {
    const mark = <AutomationKeycap mark={causeKeycapMark(cause)} size={causeMarkSize} />;
    const label = `${automationLabel[cause.kind]}: ${cause.title}`;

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

/**
 * The kind sits beside the title, and a Reminder's description reads directly
 * under it, the way an invite's body sits under its subject. The cadence
 * follows, one fact line carries status and history, and the standing
 * instruction or script is clipped to a glance. Managing the automation happens from the Agent's
 * Automations tab, never from a hover.
 */
export function MessageCauseHoverContent({ cause }: { cause: MessageCause }) {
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
