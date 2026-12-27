import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { randomShortId } from '../src/tasks/task-short-id.ts';
import { testSqlAgentHome } from './agent-home.ts';
import type { HausClient } from './haus-client.ts';
import type { HausServerHarness } from './haus-server-harness.ts';

export interface TestTask {
    chatId: string;
    id: string;
    originMessageId: string;
    projectId: string;
    shortId: string;
}

export async function startTestTask(
    harness: Pick<HausServerHarness, 'sql'>,
    owner: HausClient,
    input: {
        channelId: string;
        originMessageId?: string;
        projectId?: string;
        serverId: string;
        title: string;
    }
) {
    const originMessageId =
        input.originMessageId ??
        (
            await owner.trpc.chat.send.mutate({
                chatId: input.channelId,
                content: `Origin for ${input.title}`,
                nonce: `origin-${createOpaqueId('n')}`,
                serverId: input.serverId,
            })
        ).message.id;
    const projectId = input.projectId ?? (await testSqlAgentHome(harness.sql, input.serverId));
    const [creator] = (await harness.sql`
        select user_id from server_memberships
        where server_id = ${input.serverId} and role = 'owner' and revoked_at is null
        order by created_at limit 1
    `) as { user_id: string }[];
    if (!creator) {
        throw new Error(`Server ${input.serverId} has no Owner.`);
    }
    const chatId = createOpaqueId('cht');
    const taskId = createOpaqueId('tsk');
    const shortId = randomShortId();
    await harness.sql`
        insert into chats (id, server_id, kind) values (${chatId}, ${input.serverId}, 'task')
    `;
    await harness.sql`
        insert into tasks (id, server_id, short_id, title, chat_id, created_by_user_id,
            project_id, origin_chat_id, origin_message_id)
        values (${taskId}, ${input.serverId}, ${shortId}, ${input.title},
            ${chatId}, ${creator.user_id}, ${projectId}, ${input.channelId}, ${originMessageId})
    `;
    return { chatId, id: taskId, originMessageId, projectId, shortId } satisfies TestTask;
}
