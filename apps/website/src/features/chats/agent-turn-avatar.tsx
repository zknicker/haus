import type * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { opensPlace } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import { cn } from '../../lib/utils.ts';
import { AgentHoverCard } from '../members/agent-hover-card.tsx';
import { transcriptTurnGeometry } from './chat-transcript-turn-geometry.ts';
import type { TranscriptActorProfile } from './transcript-contract.ts';

/**
 * Agents and people share one identity mark: the uploaded square image when
 * there is one, initials otherwise.
 *
 * The transcript shows no presence dot: the sidebar and the hover card carry
 * availability, and in a column of bubbles the dot is noise.
 *
 * EntityAvatar rather than `ChatMessage.Avatar`, which takes no size and
 * hardcodes HeroUI's `md` preset. `md` rounds at `--radius * 3` while `sm` —
 * what the live-Agent path renders at 32px — rounds at `* 2`, so the two sat
 * side by side in the same column with visibly different corners at any
 * radius. One component and one preset is what actually keeps them identical.
 */
export function TurnAvatar({
    avatarUrl,
    deleted = false,
    name,
}: {
    avatarUrl?: string | null;
    deleted?: boolean;
    name: string;
}) {
    return (
        <EntityAvatar
            className={cn(deleted && 'opacity-50 grayscale')}
            name={name}
            size={transcriptTurnGeometry.avatarSize}
            src={avatarUrl}
        />
    );
}

export function AgentTurnProfileAvatar({
    actorId,
    chatId,
    displayName,
    openAgentProfile,
    profile,
    serverId,
}: {
    actorId: string | null;
    chatId?: string;
    displayName: string;
    openAgentProfile: ((agentId: string) => void) | undefined;
    profile: TranscriptActorProfile | null;
    serverId?: string;
}) {
    const avatar = (
        <TurnAvatar avatarUrl={profile?.avatarUrl} deleted={profile?.deleted} name={displayName} />
    );
    if (!(chatId && actorId && openAgentProfile) || profile?.deleted) {
        return avatar;
    }

    const trigger = (
        <AgentTurnProfileButton
            agentId={actorId}
            displayName={displayName}
            openAgentProfile={openAgentProfile}
        >
            {avatar}
        </AgentTurnProfileButton>
    );

    return serverId && profile?.kind === 'agent' ? (
        <AgentHoverCard agentId={actorId} agentName={displayName} serverId={serverId}>
            {trigger}
        </AgentHoverCard>
    ) : (
        trigger
    );
}

// Hover glances (AgentHoverCard); click opens the profile (ADR 0038).
function AgentTurnProfileButton({
    agentId,
    children,
    displayName,
    openAgentProfile,
}: {
    agentId: string;
    children: React.ReactNode;
    displayName: string;
    openAgentProfile: (agentId: string) => void;
}) {
    return (
        <button
            aria-label={`Open ${displayName}'s profile`}
            className="focus-visible:ring-focus shrink-0 cursor-(--cursor-interactive) self-start rounded-lg outline-none focus-visible:ring-2"
            onClick={() => openAgentProfile(agentId)}
            type="button"
            {...opensPlace}
        >
            {children}
        </button>
    );
}

/** Holds the avatar column for a follow-up that stacks under its author's previous bubble. */
export function TurnAvatarSlot() {
    return <div aria-hidden="true" className={transcriptTurnGeometry.avatarSlot} />;
}
