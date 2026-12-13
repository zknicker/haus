import { createAgentAuthor } from './author.mjs';
export async function scheduleAgentReminder(
    kit,
    { agentId, chatId, description, messageId, title }
) {
    const author = createAgentAuthor({
        serverId: kit.serverId,
        serverUrl: kit.harness.serverUrl,
        stamp: kit.stamp,
    });
    const token = await author.mint(agentId, chatId);
    const response = await fetch(`${kit.harness.serverUrl}/api/agent/reminders/schedule`, {
        body: JSON.stringify({
            commandId: `agent-tests-${kit.stamp}-${crypto.randomUUID()}`,
            description,
            repeat: 'daily@09:00',
            timezone: 'America/New_York',
            messageId,
            title,
        }),
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    const payload = await response.json().catch(() => null);
    if (!(response.ok && payload?.reminder?.id)) {
        throw new Error(
            `Agent Reminder schedule failed (${response.status}): ${JSON.stringify(payload)?.slice(0, 300)}`
        );
    }
    return payload.reminder;
}

export async function cancelReminder(kit, reminder, agentId) {
    if (!reminder) {
        return;
    }
    const rows = await kit
        .trpc('reminder.list', { agentId, serverId: kit.serverId, status: 'scheduled' })
        .catch(() => []);
    const current = rows.find((row) => row.id === reminder.id);
    if (current) {
        await kit
            .trpc('reminder.cancel', {
                commandId: `agent-tests-cleanup-${kit.stamp}`,
                expectedVersion: current.version,
                reminderId: current.id,
                serverId: kit.serverId,
            })
            .catch(() => undefined);
    }
}
