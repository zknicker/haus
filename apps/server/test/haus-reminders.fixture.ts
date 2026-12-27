import { afterAll, beforeAll } from 'bun:test';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { testSqlAgentHome } from './agent-home.ts';
import { joinTestChannel } from './channel.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestServer } from './server.fixture.ts';

interface SuiteState {
    agentId: string;
    anchorMessageId: string;
    chatId: string;
    connection: HausConnection;
    harness: HausServerHarness;
    owner: HausClient;
    serverId: string;
}

export const suiteState: SuiteState = {} as SuiteState;

export async function addAgent(id: string) {
    const handle = id.replaceAll('_', '-');
    await suiteState.harness.sql`
        insert into agents (id, server_id, handle, display_name, home_timezone, home_project_id)
        values (${id}, ${suiteState.serverId}, ${handle}, ${id}, 'America/New_York', ${await testSqlAgentHome(suiteState.harness.sql, suiteState.serverId)})
    `;
    await joinSuiteChannel(id);
}

async function joinSuiteChannel(agentId: string) {
    const { chatId, harness, serverId } = suiteState;
    await joinTestChannel(harness.sql, { agentIds: [agentId], chatId, serverId });
}

export function registerSuiteLifecycle() {
    beforeAll(async () => {
        suiteState.harness = await startHausServerHarness();
        suiteState.connection = await connectHausDatabase(suiteState.harness.databaseUrl);
        const token = await suiteState.harness.humans.mintSessionToken('user_reminder_owner');
        suiteState.owner = createHausClient(suiteState.harness, token);
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Reminder Server',
            slug: 'reminder-server',
        });
        suiteState.serverId = server.id;
        suiteState.chatId = server.channels[0].id;
        const anchor = await suiteState.owner.trpc.chat.send.mutate({
            chatId: suiteState.chatId,
            content: 'Check deployment health.',
            nonce: 'reminder-anchor',
            serverId: suiteState.serverId,
        });
        suiteState.anchorMessageId = anchor.message.id;
        suiteState.agentId = 'agt_reminder_author';
        await suiteState.harness.sql`
        insert into agents (id, server_id, handle, display_name, home_timezone, home_project_id)
        values (${suiteState.agentId}, ${suiteState.serverId}, 'reminder-cove', 'Cove', 'America/New_York', ${await testSqlAgentHome(suiteState.harness.sql, suiteState.serverId)})
    `;
        await joinSuiteChannel(suiteState.agentId);
    });

    afterAll(async () => {
        suiteState.owner.close();
        await suiteState.connection.close();
        await suiteState.harness.close();
    });
}
