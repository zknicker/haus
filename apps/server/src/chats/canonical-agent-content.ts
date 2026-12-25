import type { HausDatabase } from '../postgres/connection.ts';
import { canonicalizeAgentMessageContentForPersistence } from './canonicalize-agent-references.ts';
import { AgentMessageContentTooLongError } from './send-agent-message-errors.ts';

const maxAgentMessageContentLength = 32_000;

export async function canonicalAgentContent(
    tx: Pick<HausDatabase, 'select'>,
    input: { content: string; serverId: string },
    existingContent: string | undefined
) {
    const canonical =
        existingContent === input.content
            ? input.content
            : await canonicalizeAgentMessageContentForPersistence(tx, {
                  content: input.content,
                  existingContent,
                  serverId: input.serverId,
              });
    if (canonical.length > maxAgentMessageContentLength) {
        throw new AgentMessageContentTooLongError();
    }
    return canonical;
}
