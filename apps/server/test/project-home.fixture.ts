import type { SQL } from 'bun';

export async function homeAgentsInChannel(
    sql: SQL,
    serverId: string,
    chatId: string,
    agentIds: readonly string[]
) {
    const keyId = `tky_${chatId.slice(4)}`;
    const key = `H${chatId
        .slice(-4)
        .toUpperCase()
        .replace(/[^A-Z0-9]/gu, 'X')}`;
    await sql`
        insert into task_keys (id, server_id, key) values (${keyId}, ${serverId}, ${key})
        on conflict do nothing
    `;
    await sql`
        insert into projects (chat_id, server_id, task_key_id)
        values (${chatId}, ${serverId}, ${keyId})
        on conflict do nothing
    `;
    for (const agentId of agentIds) {
        await sql`update agents set home_project_id = ${chatId} where id = ${agentId}`;
    }
}
