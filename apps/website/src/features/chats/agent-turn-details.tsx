import * as React from 'react';
import type { TranscriptEntry } from './chat-transcript-model.ts';
import { getItemRunId } from './chat-transcript-model.ts';
import type { TranscriptRenderContextValue } from './chat-transcript-render-context.tsx';
import { ServerTurnDetailsDrawer } from './server-turn-details-drawer.tsx';
import type { TranscriptActorProfile } from './transcript-contract.ts';

type TurnEntry = Extract<TranscriptEntry, { kind: 'turn' }>;

export function AgentTurnDetails({
    context,
    details,
    entry,
    name,
    profile,
}: {
    context: TranscriptRenderContextValue;
    details: ReturnType<typeof useTurnDetails>;
    entry: TurnEntry;
    name: string;
    profile: TranscriptActorProfile | null;
}) {
    const turnDetails = context.turnDetails;

    if (!(details.mounted && turnDetails)) {
        return null;
    }

    return (
        <ServerTurnDetailsDrawer
            access={turnDetails.access}
            agentAvatarUrl={profile?.avatarUrl ?? null}
            agentId={entry.actor?.id ?? null}
            agentName={name}
            onOpenChange={details.setOpen}
            open={details.isOpen}
            runId={entry.items.map(getItemRunId).find((value) => value !== null) ?? null}
            serverId={turnDetails.serverId}
        />
    );
}

export function useTurnDetails() {
    const [isOpen, setOpen] = React.useState(false);
    const [mounted, setMounted] = React.useState(false);
    const open = React.useCallback(() => {
        setMounted(true);
        setOpen(true);
    }, []);

    return { isOpen, mounted, open, setOpen };
}
