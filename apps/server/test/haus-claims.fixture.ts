import { afterAll, beforeAll } from 'bun:test';
import { randomBytes } from 'node:crypto';
import { testSqlAgentHome } from './agent-home.ts';
import { joinTestChannel } from './channel.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';

interface SuiteState {
    harness: HausServerHarness;
    owner: HausClient;
}

export const suiteState: SuiteState = {} as SuiteState;

export async function addClaimPeer(serverId: string, chatId?: string) {
    const subject = `user_claim_peer_${crypto.randomUUID()}`;
    const client = createHausClient(
        suiteState.harness,
        await suiteState.harness.humans.mintSessionToken(subject)
    );
    await client.trpc.server.create.mutate({
        displayName: 'Claim Peer Root',
        slug: `claim-peer-${crypto.randomUUID().slice(0, 8)}`,
    });
    const [{ id: userId }] = (await suiteState.harness.sql`
        select id from users where auth_subject = ${subject}
    `) as { id: string }[];
    await suiteState.harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values (${`mem_${crypto.randomUUID()}`}, ${serverId}, ${userId}, 'member')
    `;
    if (chatId) {
        await joinTestChannel(suiteState.harness.sql, { chatId, serverId, userIds: [userId] });
    }

    return { client, userId };
}

export async function addClaimAgent(serverId: string, chatId?: string) {
    const computerId = `cmp_${randomBytes(12).toString('base64url')}`;
    const agentId = `agt_${randomBytes(12).toString('base64url')}`;
    const handle = `ada-${crypto.randomUUID().slice(0, 8)}`;
    const [{ id: attachedByUserId }] = (await suiteState.harness.sql`
        select user_id as id from server_memberships
        where server_id = ${serverId} and role = 'owner' limit 1
    `) as { id: string }[];
    await suiteState.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash)
        values (${computerId}, ${serverId}, ${attachedByUserId}, ${randomBytes(32).toString('hex')})
    `;
    await suiteState.harness.sql`
        insert into agents (id, server_id, computer_id, handle, display_name,
            desired_model_id, desired_runtime_id, home_timezone, home_project_id)
        values (${agentId}, ${serverId}, ${computerId}, ${handle}, 'Ada',
            'fake-model', 'fake', 'UTC', ${await testSqlAgentHome(suiteState.harness.sql, serverId)})
    `;
    if (chatId) {
        await joinTestChannel(suiteState.harness.sql, { agentIds: [agentId], chatId, serverId });
    }
    return { agentId, handle };
}

export function registerSuiteLifecycle() {
    beforeAll(async () => {
        suiteState.harness = await startHausServerHarness();
        suiteState.owner = createHausClient(
            suiteState.harness,
            await suiteState.harness.humans.mintSessionToken('user_claim_owner')
        );
    });

    afterAll(async () => {
        suiteState.owner.close();
        await suiteState.harness.close();
    });
}
