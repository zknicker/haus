import { afterAll, beforeAll } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import { joinTestChannel } from './channel.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestServer } from './server.fixture.ts';

interface SuiteState {
    admin: HausClient;
    channelId: string;
    doomedAgentId: string;
    doomedToken: string;
    harness: HausServerHarness;
    member: HausClient;
    outsider: HausClient;
    owner: HausClient;
    peerToken: string;
    sageAgentId: string;
    sageAnchorId: string;
    sageToken: string;
    serverId: string;
    ownerUserId: string;
}

export const suiteState: SuiteState = {} as SuiteState;

export const computerId = 'cmp_triggerapihost01';

export const credentialHash = 'f'.repeat(64);

export const codexRuntime = {
    id: 'codex',
    label: 'Codex',
    models: [{ id: 'gpt-5.6-sol', label: 'Sol' }],
};

export async function createOperatorTrigger(title: string, instruction?: string) {
    return await suiteState.owner.trpc.trigger.create.mutate({
        agentId: suiteState.sageAgentId,
        ...(instruction ? { instruction } : {}),
        kind: 'webhook',
        serverId: suiteState.serverId,
        title,
    });
}

export async function fire(triggerId: string, secret: string | undefined, payload = '') {
    const response = await fetch(new URL(`/api/triggers/${triggerId}`, suiteState.harness.url), {
        body: payload,
        headers: secret ? { authorization: `Bearer ${secret}` } : {},
        method: 'POST',
    });
    return response.status;
}

export async function agentRequest(
    token: string,
    method: 'DELETE' | 'GET' | 'POST',
    path: string,
    body?: unknown
) {
    const response = await fetch(new URL(path, suiteState.harness.url), {
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        headers: {
            authorization: `Bearer ${token}`,
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        method,
    });
    return {
        body: (await response.json()) as {
            code?: string;
            fire?: Record<string, unknown>;
            fires?: Array<Record<string, unknown> & { id?: string }>;
            kind?: string;
            secret?: string;
            trigger?: Record<string, unknown> & { id?: string };
            triggers?: Record<string, unknown>[];
        },
        status: response.status,
    };
}

export async function createAgent(displayName: string, handle: string) {
    const created = await createHomedAgent(suiteState.owner, {
        computerId,
        displayName,
        handle,
        modelId: 'gpt-5.6-sol',
        runtimeId: 'codex',
        serverId: suiteState.serverId,
    });
    await joinTestChannel(suiteState.harness.sql, {
        agentIds: [created.agent.id],
        chatId: suiteState.channelId,
        serverId: suiteState.serverId,
    });
    return created.agent.id;
}

export async function sendAnchor(content: string, nonce: string) {
    const sent = await suiteState.owner.trpc.chat.send.mutate({
        chatId: suiteState.channelId,
        content,
        nonce,
        serverId: suiteState.serverId,
    });
    return sent.message.id;
}

export async function mintRunner(agentId: string, runId: string) {
    const response = await fetch(new URL('/computer/runner/mint', suiteState.harness.url), {
        body: JSON.stringify({ agentId, chatId: suiteState.channelId, credentialHash, runId }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    if (!response.ok) {
        throw new Error(`mint failed: ${response.status}`);
    }
    return ((await response.json()) as { runnerToken: string }).runnerToken;
}

export async function addHuman(subject: string, role: 'admin' | 'member') {
    const client = await signIn(subject);
    await client.trpc.server.create.mutate({
        displayName: `${subject} Root`,
        slug: `${subject.replaceAll('_', '-')}-root`,
    });
    await suiteState.harness.sql`
        insert into server_memberships (id, server_id, user_id, role, handle)
        values (
            ${`mem_${subject}`}, ${suiteState.serverId}, ${await readUserId(subject)}, ${role},
            ${`trigger-${role}`}
        )
    `;
    return client;
}

export async function readUserId(subject: string) {
    const [user] = (await suiteState.harness.sql`
        select id from users where auth_subject = ${subject}
    `) as { id: string }[];
    return user.id;
}

export async function signIn(subject: string) {
    return createHausClient(
        suiteState.harness,
        await suiteState.harness.humans.mintSessionToken(subject)
    );
}

export function registerSuiteLifecycle() {
    beforeAll(async () => {
        suiteState.harness = await startHausServerHarness();
        suiteState.owner = await signIn('user_trigger_api_owner');
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Trigger API Server',
            slug: 'trigger-api-server',
        });
        suiteState.serverId = server.id;
        suiteState.channelId = server.channels[0].id;
        suiteState.ownerUserId = await readUserId('user_trigger_api_owner');
        await suiteState.harness.sql`
        update server_memberships set handle = 'trigger-owner'
        where server_id = ${suiteState.serverId} and user_id = ${suiteState.ownerUserId}
    `;
        await suiteState.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values (${computerId}, ${suiteState.serverId}, ${suiteState.ownerUserId}, ${credentialHash}, ${{ runtimes: [codexRuntime] }}::jsonb, 'healthy')
    `;
        suiteState.sageAgentId = await createAgent('Sage', 'sage');
        const peerAgentId = await createAgent('Peer', 'peer');
        suiteState.doomedAgentId = await createAgent('Doomed', 'doomed');
        suiteState.sageAnchorId = await sendAnchor('Wire the alert to Sage', 'trigger_api_anchor');
        suiteState.sageToken = await mintRunner(suiteState.sageAgentId, 'run_trigger_api_sage');
        suiteState.peerToken = await mintRunner(peerAgentId, 'run_trigger_api_peer');
        suiteState.doomedToken = await mintRunner(
            suiteState.doomedAgentId,
            'run_trigger_api_doomed'
        );
        suiteState.admin = await addHuman('user_trigger_api_admin', 'admin');
        suiteState.member = await addHuman('user_trigger_api_member', 'member');
        suiteState.outsider = await signIn('user_trigger_api_outsider');
        await suiteState.outsider.trpc.server.create.mutate({
            displayName: 'Outsider Server',
            slug: 'trigger-api-outsider',
        });
    });

    afterAll(async () => {
        suiteState.owner?.close();
        suiteState.admin?.close();
        suiteState.member?.close();
        suiteState.outsider?.close();
        await suiteState.harness?.close();
    });
}
