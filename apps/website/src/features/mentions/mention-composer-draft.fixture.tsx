import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { TrpcTestProvider } from '../../test-support/trpc-test-provider.tsx';
import {
    readChatDraft,
    recoverFailedChatDraft,
    takeChatDraftForSend,
    updateChatDraftContent,
    updateChatDraftMentions,
} from '../servers/chat/chat-draft-store.ts';
import { useChatDraft } from '../servers/chat/use-chat-draft.ts';
import type { Mention } from './mention-types.ts';
import { MentionComposerEditor, useServerMentionComposer } from './use-mention-composer.tsx';

const draftKey = 'server:srv_1:chat:cht_1';
const cove: Mention = {
    end: 5,
    id: 'agent://agt_cove',
    kind: 'agent',
    label: 'Cove',
    projection: 'agent-reference',
    start: 0,
    text: '@Cove',
};

updateChatDraftContent(draftKey, '@Cove look at this');
updateChatDraftMentions(draftKey, [cove]);

function Composer() {
    const { content, mentions, updateContent, updateMentions } = useChatDraft(draftKey);
    const composer = useServerMentionComposer({
        agents: [],
        chatTarget: { chatId: 'cht_1', kind: 'chat' },
        content,
        mentionableAgentIds: ['agt_cove'],
        mentions,
        onMentionsChange: updateMentions,
        onTextChange: updateContent,
        serverId: 'srv_1',
    });
    const [sent, setSent] = React.useState<ReturnType<typeof takeChatDraftForSend> | null>(null);
    const stored = readChatDraft(draftKey).mentions.map((mention) => mention.id);
    return (
        <>
            <MentionComposerEditor ariaLabel="Message" composer={composer} name="message" />
            <button onClick={() => setSent(takeChatDraftForSend(draftKey))} type="button">
                Send
            </button>
            <button onClick={() => sent && recoverFailedChatDraft(draftKey, sent)} type="button">
                Fail
            </button>
            <output>{stored.join(',')}</output>
        </>
    );
}

const root = document.getElementById('root');
if (!root) {
    throw new Error('Root element not found.');
}
createRoot(root).render(
    <TrpcTestProvider>
        <Composer />
    </TrpcTestProvider>
);
