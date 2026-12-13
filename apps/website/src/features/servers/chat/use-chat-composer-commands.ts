import type { Agent } from '@haus/api';
import { useChatComposerFocusRequest } from '../../../commands/chat-composer-focus.ts';
import {
    appendComposerInsert,
    useChatComposerInsertRequest,
} from '../../../commands/chat-composer-insert.ts';
import { useChatComposerMentionRequest } from '../../../commands/chat-composer-mention.ts';
import { useViewShown, useViewShownChange } from '../../../hooks/desktop-tabs/view-shown.ts';
import { buildAgentMentionOption } from '../../mentions/mention-options.ts';
import type { MentionOption } from '../../mentions/mention-types.ts';

export function useChatComposerCommands({
    agents,
    chatId,
    focusOnReveal,
    focusTextEditor,
    insertMention,
    updateContent,
}: {
    agents: readonly Agent[];
    chatId: string | undefined;
    focusOnReveal: boolean;
    focusTextEditor: () => void;
    insertMention: (option: MentionOption) => void;
    updateContent: (update: (current: string) => string) => void;
}) {
    const viewShown = useViewShown();
    useViewShownChange((shown) => {
        if (shown && focusOnReveal) {
            requestAnimationFrame(focusTextEditor);
        }
    });
    useChatComposerFocusRequest(() => {
        if (viewShown.isShown()) {
            focusTextEditor();
        }
    });
    useChatComposerInsertRequest((text) => {
        if (!viewShown.isShown()) {
            return;
        }
        updateContent((current) => appendComposerInsert(current, text));
        requestAnimationFrame(focusTextEditor);
    });
    useChatComposerMentionRequest(chatId ?? null, ({ agentId }) => {
        const agent = agents.find((candidate) => candidate.id === agentId);
        if (!(agent && viewShown.isShown())) {
            return;
        }
        insertMention(
            buildAgentMentionOption({
                agentId,
                agents: [{ id: agent.id, name: agent.displayName }],
            })
        );
    });
}
