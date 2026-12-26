import type { Chat } from '@haus/api';
import { parseHausRichReferences } from '@haus/api/rich-references';
import { useChannelMembers } from '../../../hooks/servers/use-channel-members.ts';
import { mentionedOutsiders } from '../../../lib/channel-membership.ts';
import { buildChatComposerSubmission } from '../../chats/chat-composer-submission.ts';
import type { ChatDraftContents } from './chat-draft-store.ts';

export function useAddAndSend({
    channel,
    draft,
    refused,
    submit,
}: {
    channel: Chat | undefined;
    draft: Pick<ChatDraftContents, 'content' | 'mentions'>;
    refused: boolean;
    submit: () => Promise<void>;
}) {
    const { add, error } = useChannelMembers('inline');
    if (!(channel && refused)) {
        return { addAndSend: null, error };
    }
    const outsiders = mentionedOutsiders(
        channel,
        parseHausRichReferences(buildChatComposerSubmission(draft).content)
    );
    const isEveryoneInside = outsiders.agentIds.length + outsiders.userIds.length === 0;
    return {
        addAndSend: isEveryoneInside
            ? null
            : async () => {
                  if ((await add(channel, outsiders)).saved) {
                      await submit();
                  }
              },
        error,
    };
}
