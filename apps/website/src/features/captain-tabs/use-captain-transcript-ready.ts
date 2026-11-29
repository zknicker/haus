import type { Chat } from '@haus/api';
import * as React from 'react';
import { useHasPendingMessageReveal } from '../../hooks/servers/use-pending-message-reveal.ts';
import { captainTabKey } from './captain-tabs-model.ts';
import { selectCaptainChatTab, useCaptainTabs } from './captain-tabs-store.ts';

export function useCaptainTranscriptReady(
    chat: Pick<Chat, 'id' | 'kind' | 'peerAgentId'>,
    loaded: boolean
) {
    const captainId = chat.kind === 'captain' ? chat.peerAgentId : null;
    const selected = useCaptainTabs(captainId ?? '').selected;
    const revealPending = useHasPendingMessageReveal(chat.id);
    React.useEffect(() => {
        if (captainId && revealPending && selected) {
            selectCaptainChatTab(captainId, captainTabKey);
        }
    }, [captainId, revealPending, selected]);
    return loaded && selected === null;
}
