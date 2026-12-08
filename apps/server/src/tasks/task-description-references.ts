import type { TaskDetail } from '@haus/api';
import { readBareReferenceTokens } from '../chats/bare-reference-tokens.ts';
import { canonicalizeAgentMessageContentForPersistence } from '../chats/canonicalize-agent-references.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { resolveTaskLinks } from './task-reference-links.ts';

type TaskDescriptionReferences = Pick<TaskDetail, 'descriptionContent' | 'descriptionTaskLinks'>;

export async function readTaskDescriptionReferences(
    db: Pick<HausDatabase, 'select'>,
    input: { description: string; serverId: string }
): Promise<TaskDescriptionReferences> {
    const content =
        readBareReferenceTokens(input.description).length === 0
            ? input.description
            : await canonicalizeAgentMessageContentForPersistence(db, {
                  content: input.description,
                  serverId: input.serverId,
              });
    return {
        descriptionContent: content,
        descriptionTaskLinks: await resolveTaskLinks(db, { content, serverId: input.serverId }),
    };
}
