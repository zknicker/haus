import type { ArtifactAuthor, ArtifactCreator, ArtifactCreatorSummary } from '@haus/api';
import type { HumanDirectory } from '../servers/human-identity.ts';

export interface ArtifactCreatorDirectory {
    avatar(creator: ArtifactAuthor): { name: string; src: string | null };
    isSelf(creator: ArtifactAuthor): boolean;
    name(creator: ArtifactAuthor): string;
}

export function artifactCreatorDirectory(
    agents: readonly { avatarUrl: string | null; displayName: string; id: string }[],
    humans: HumanDirectory
) {
    const byId = new Map(agents.map((agent) => [agent.id, agent]));
    const isSelf = (creator: ArtifactAuthor) =>
        creator.type === 'user' && humans.isSelf(creator.user_id);
    const agentName = (agentId: string) => byId.get(agentId)?.displayName ?? 'Removed Captain';
    return {
        avatar: (creator) => {
            if (creator.type === 'haus') {
                return { name: 'Haus', src: null };
            }
            return creator.type === 'user'
                ? { name: humans.name(creator.user_id), src: humans.avatarUrl(creator.user_id) }
                : {
                      name: agentName(creator.agent_id),
                      src: byId.get(creator.agent_id)?.avatarUrl ?? null,
                  };
        },
        isSelf,
        name: (creator) => {
            if (creator.type === 'haus') {
                return 'Haus';
            }
            if (creator.type === 'agent') {
                return agentName(creator.agent_id);
            }
            return isSelf(creator) ? 'You' : humans.name(creator.user_id);
        },
    } satisfies ArtifactCreatorDirectory;
}

export interface ArtifactCreatorOption {
    creator: ArtifactCreator;
    key: string;
    label: string;
}

export function artifactCreatorOptions(
    summaries: readonly ArtifactCreatorSummary[],
    directory: ArtifactCreatorDirectory,
    selected: ArtifactCreator | null = null
) {
    const creators = summaries.map((summary) => summary.creator);
    if (selected && !creators.some((creator) => creatorKey(creator) === creatorKey(selected))) {
        creators.push(selected);
    }
    const rank = (creator: ArtifactCreator) =>
        directory.isSelf(creator) ? 0 : creator.type === 'agent' ? 1 : 2;
    return creators
        .map((creator, index) => ({ creator, index }))
        .sort((a, b) => rank(a.creator) - rank(b.creator) || a.index - b.index)
        .map(({ creator }) => ({
            creator,
            key: creatorKey(creator),
            label: directory.name(creator),
        }));
}

export function creatorKey(creator: ArtifactCreator) {
    return creator.type === 'agent' ? `agent:${creator.agent_id}` : `user:${creator.user_id}`;
}

export function parseCreatorKey(key: string | null) {
    const separator = key?.indexOf(':') ?? -1;
    if (!key || separator < 1 || separator === key.length - 1) {
        return null;
    }
    const type = key.slice(0, separator);
    const id = key.slice(separator + 1);
    if (type === 'agent') {
        return { agent_id: id, type } satisfies ArtifactCreator | null;
    }
    return (type === 'user' ? { type, user_id: id } : null) satisfies ArtifactCreator | null;
}
