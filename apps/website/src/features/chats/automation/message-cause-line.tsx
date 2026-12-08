import type { MessageCause } from '@haus/api';
import { CursorHoverCard } from '../../../components/ui/cursor-hover-card.tsx';
import { cn } from '../../../lib/utils.ts';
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
 * Why an Agent spoke, as a footnote directly under its bubble — where
 * iMessage puts "Delivered" — in line with the bubble's text: the
 * automation's key, its title in the muted-strong ink, then its cadence or
 * trigger kind quieter. A fire writes nothing to the transcript, so this is
 * the only chat-visible trace of a Trigger or Reminder going off. Hovering
 * previews the automation from the message's own `cause`; pressing opens the
 * owning Agent's Automations tab, the one place it is managed.
 *
 * Title, glyph, and summary are snapshotted onto the message, so the
 * footnote outlives the automation and reads the same after it is archived;
 * only the hover card's live facts and the way into Automations go.
 */
export function MessageCauseLine({ cause }: { cause: MessageCause }) {
    const content = (
        <>
            <AutomationKeycap mark={causeKeycapMark(cause)} size={causeMarkSize} />
            <span className="text-muted min-w-0 truncate font-medium">{cause.title}</span>
            <span className="text-context-line-quiet min-w-0 shrink-[4] truncate">
                {cause.summary}
            </span>
        </>
    );

    return (
        <div className="transcript-cause-footnote" data-message-cause="">
            <CursorHoverCard
                className="w-fit max-w-72"
                content={<MessageCauseHoverContent cause={cause} />}
                triggerClassName="flex min-w-0 max-w-full"
            >
                {cause.live ? (
                    <AgentProfileLink
                        agentId={cause.ownerAgentId}
                        aria-label={`Open ${automationNoun[cause.kind]}: ${cause.title}`}
                        className={cn(
                            footnoteClassName,
                            'cursor-(--cursor-interactive) hover:underline'
                        )}
                        data-testid="message-cause-line"
                        drill="automations"
                    >
                        {content}
                    </AgentProfileLink>
                ) : (
                    <span className={footnoteClassName} data-testid="message-cause-line">
                        {content}
                    </span>
                )}
            </CursorHoverCard>
        </div>
    );
}

const causeMarkSize = 15;
const footnoteClassName =
    'flex h-5 min-w-0 max-w-full items-center gap-1.5 text-left text-xs leading-5';

const automationNoun = {
    reminder: 'reminder',
    trigger: 'trigger',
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
