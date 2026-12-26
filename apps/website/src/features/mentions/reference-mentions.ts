import type { Agent, TaskLink } from '@haus/api';
import type { HumanDirectory } from '../servers/human-identity.ts';
import {
    applyAgentMentionAppearance,
    applyHumanMentionAppearance,
    readMentionsFromMarkdown,
} from './mention-metadata.ts';
import { applyTaskLinks } from './task-reference-scan.ts';

export interface ReferenceDirectory {
    agentsById: ReadonlyMap<string, Pick<Agent, 'avatarUrl' | 'displayName'>>;
    humans: HumanDirectory;
}

export function readReferenceMentions(
    content: string,
    taskLinks: readonly TaskLink[] | undefined,
    { agentsById, humans }: ReferenceDirectory
) {
    return applyTaskLinks(
        applyHumanMentionAppearance(
            applyAgentMentionAppearance(readMentionsFromMarkdown(content), (agentId) => {
                const agent = agentId ? agentsById.get(agentId) : undefined;
                return {
                    avatarUrl: agent?.avatarUrl ?? null,
                    displayName: agent?.displayName ?? null,
                    primaryColor: null,
                };
            }),
            (userId) => ({
                avatarUrl: humans.avatarUrl(userId ?? null),
                displayName: humans.member(userId ?? null) ? humans.name(userId ?? null) : null,
            })
        ),
        taskLinks
    );
}
