import type { HausDatabase } from '../../postgres/connection.ts';
import { memberUpdatedTopic } from '../../realtime/topics.ts';
import { listAccessibleServers } from '../../servers/accessible-servers.ts';
import type { HausUser } from '../../users/haus-user.ts';

export async function announceHumanProfileChange(
    db: HausDatabase,
    member: HausUser | null
): Promise<void> {
    if (!member) {
        return;
    }

    for (const server of await listAccessibleServers(db, member.id)) {
        memberUpdatedTopic.announce({ memberId: member.id, serverId: server.id });
    }
}
