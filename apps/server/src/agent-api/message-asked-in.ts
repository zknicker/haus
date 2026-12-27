import type { HausAgentMessage } from '@haus/api';
import { readAskedIn } from '../agent-delivery/asked-in.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';

export async function withAskedIn<Row extends { message: HausAgentMessage }>(
    db: HausDatabase,
    runner: Pick<ResolvedRunner, 'agentId' | 'serverId'>,
    rows: Row[]
) {
    const askedIn = await readAskedIn(db, {
        agentId: runner.agentId,
        messageIds: rows.map(({ message }) => message.id),
        serverId: runner.serverId,
    });
    return rows.map((row) => {
        const asked = askedIn.get(row.message.id);
        return asked
            ? {
                  ...row,
                  message: {
                      ...row.message,
                      asked_in: { message_id: asked.messageId, target: asked.target },
                  },
              }
            : row;
    });
}

export async function messagesWithAskedIn(
    db: HausDatabase,
    runner: Pick<ResolvedRunner, 'agentId' | 'serverId'>,
    messages: HausAgentMessage[]
) {
    const rows = await withAskedIn(
        db,
        runner,
        messages.map((message) => ({ message }))
    );
    return rows.map(({ message }) => message);
}
