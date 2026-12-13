import type { ServerMember } from '@haus/api/membership';

export function humanDisplayName(member: Pick<ServerMember, 'displayName' | 'userId'>) {
    return member.displayName ?? `Human ${member.userId.slice(-6)}`;
}

export function humanHandle(member: Pick<ServerMember, 'handle'>) {
    return (member.handle ? `@${member.handle}` : null) satisfies null | string;
}

export interface HumanDirectory {
    avatarUrl(userId: null | string): null | string;
    handle(userId: null | string): null | string;
    isSelf(userId: null | string): boolean;
    member(userId: null | string): ServerMember | null;
    name(userId: null | string): string;
}

export function humanDirectory(members: readonly ServerMember[], viewerUserId?: null | string) {
    const byId = new Map(members.map((member) => [member.userId, member]));
    const find = (userId: null | string) => (userId ? (byId.get(userId) ?? null) : null);

    return {
        avatarUrl: (userId) => find(userId)?.avatarUrl ?? null,
        isSelf: (userId) => Boolean(userId) && userId === viewerUserId,
        handle: (userId) => {
            const member = find(userId);
            return member ? humanHandle(member) : null;
        },
        member: find,
        name: (userId) => {
            const member = find(userId);
            if (member) {
                return humanDisplayName(member);
            }
            return userId ? `Human ${userId.slice(-6)}` : 'Human';
        },
    } satisfies HumanDirectory;
}
