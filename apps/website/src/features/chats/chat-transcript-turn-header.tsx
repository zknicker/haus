import { Chip } from '@heroui/react';
import type { ReactNode } from 'react';
import { requestChatComposerMention } from '../../commands/chat-composer-mention.ts';
import { cn } from '../../lib/utils.ts';
import { transcriptTurnGeometry } from './chat-transcript-turn-geometry.ts';

/**
 * The author's name above their first bubble, and nothing else: the time
 * shows with the hover actions, what an Agent is generally for belongs to its
 * hover card and profile, and what a message answers sits on the context line
 * between this name and the bubble. An Agent's name takes its colour
 * (`.transcript-turn-name` in the theme).
 */
export function TurnHeader({
    children,
    composerId,
    deleted = false,
    displayName,
    mentionAgentId,
    onClick,
}: {
    children?: ReactNode;
    composerId?: string;
    deleted?: boolean;
    displayName: string;
    mentionAgentId?: string;
    onClick?: () => void;
}) {
    return (
        <div className={cn(transcriptTurnGeometry.header, transcriptTurnGeometry.lead)}>
            <TurnHeaderName
                composerId={composerId}
                deleted={deleted}
                displayName={displayName}
                mentionAgentId={mentionAgentId}
                onClick={onClick}
            />
            {deleted ? (
                <Chip size="sm" variant="secondary">
                    DELETED
                </Chip>
            ) : null}
            {children}
        </div>
    );
}

/**
 * The author's name, and what pressing it does. Mentioning wins over opening a
 * profile: an Agent whose name is a mention target is a name you are about to
 * type, and a name nothing can be done with is plain text rather than a
 * control that does nothing.
 */
function TurnHeaderName({
    composerId,
    deleted,
    displayName,
    mentionAgentId,
    onClick,
}: {
    composerId?: string;
    deleted: boolean;
    displayName: string;
    mentionAgentId?: string;
    onClick?: () => void;
}) {
    const className = cn(
        transcriptTurnGeometry.name,
        deleted ? 'text-muted' : 'transcript-turn-name'
    );
    const press =
        mentionAgentId && composerId
            ? () => requestChatComposerMention({ agentId: mentionAgentId, composerId })
            : onClick;

    if (!press) {
        return <span className={className}>{displayName}</span>;
    }

    return (
        <button
            aria-label={mentionAgentId && composerId ? `Mention ${displayName}` : undefined}
            className={cn(className, 'cursor-(--cursor-interactive) hover:underline')}
            onClick={press}
            type="button"
        >
            {displayName}
        </button>
    );
}

export function resolveMentionAgentId(
    actorId: null | string,
    actorKind: 'agent' | 'participant' | 'profile' | undefined,
    canRequestMention: boolean
) {
    return canRequestMention && actorKind === 'agent' ? (actorId ?? undefined) : undefined;
}
