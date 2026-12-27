import { afterAll, beforeAll } from 'bun:test';
import type { DeliveryTransport } from '../src/agent-delivery/delivery.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createHomedAgent } from './agent-home.fixture.ts';
import { joinTestChannel } from './channel.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestServer } from './server.fixture.ts';

interface SuiteState {
    agentId: string;
    anchorMessageId: string;
    bystander: HausClient;
    channelId: string;
    connection: HausConnection;
    harness: HausServerHarness;
    outsider: HausClient;
    owner: HausClient;
    peerAgentId: string;
    runnerToken: string;
    serverId: string;
}

export const suiteState: SuiteState = {} as SuiteState;

export const computerId = 'cmp_provenancehost1x';

export const credentialHash = 'c'.repeat(64);

export const codexRuntime = {
    id: 'codex',
    label: 'Codex',
    models: [{ id: 'gpt-5.6-sol', label: 'Sol' }],
};

export class OfflineTransport implements DeliveryTransport {
    isOnline() {
        return false;
    }

    send() {
        return false;
    }
}

export async function startCleanRun(runId: string) {
    suiteState.runnerToken = await beginRun(`${runId}_drain`);
    await pullEvents();
    suiteState.runnerToken = await beginRun(runId);
}

export async function fireNewTrigger(title: string, slug: string, payload: string) {
    const created = await agentRequest('POST', '/api/agent/triggers', {
        messageId: suiteState.anchorMessageId,
        title,
    });
    if (!created.body.trigger?.id) {
        throw new Error(`Trigger creation failed for ${slug}.`);
    }
    return await fireTrigger(created.body.trigger.id, created.body.secret ?? '', payload);
}

export async function readCause(messageId: string) {
    const [row] = (await suiteState.harness.sql`
        select attribution, trigger_fire_id, reminder_fire_id
        from message_causes where message_id = ${messageId}
    `) as Array<{
        attribution: string;
        reminder_fire_id: string | null;
        trigger_fire_id: string | null;
    }>;
    return row ?? null;
}

export async function authorlessMessageCount() {
    const rows = (await suiteState.harness.sql`
        select id from chat_messages
        where server_id = ${suiteState.serverId}
          and author_user_id is null and author_agent_id is null
    `) as { id: string }[];
    return rows.length;
}

export async function pullEvents() {
    const response = await fetch(new URL('/api/agent/events', suiteState.harness.url), {
        headers: { authorization: `Bearer ${suiteState.runnerToken}` },
        method: 'GET',
    });
    return (await response.json()) as {
        automations: Array<Record<string, unknown> & { id: string }>;
        messages: Array<{ message: { id: string } }>;
    };
}

export async function fireTrigger(triggerId: string, secret: string, payload: string) {
    const response = await fetch(new URL(`/api/triggers/${triggerId}`, suiteState.harness.url), {
        body: payload,
        headers: { authorization: `Bearer ${secret}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    const body = (await response.json()) as { fireId?: string };
    if (response.status !== 202 || !body.fireId) {
        throw new Error(`Trigger fire failed: ${response.status}`);
    }
    return body.fireId;
}

export async function agentRequest(
    method: 'GET' | 'POST',
    path: string,
    body?: unknown,
    token = suiteState.runnerToken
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
            message?: string;
            rows?: Array<{ firstShortId: string; latestShortId: string; target: string }>;
            secret?: string;
            trigger?: { id?: string };
        } & { message?: { id?: string } | string },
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
    return created.agent;
}

export async function beginRun(runId: string) {
    return await beginRunFor(suiteState.agentId, runId);
}

export async function mintRunnerToken(runAgentId: string, runId: string) {
    const response = await fetch(new URL('/computer/runner/mint', suiteState.harness.url), {
        body: JSON.stringify({
            agentId: runAgentId,
            chatId: suiteState.channelId,
            credentialHash,
            runId,
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    if (!response.ok) {
        throw new Error(`mint failed: ${response.status}`);
    }
    return ((await response.json()) as { runnerToken: string }).runnerToken;
}

export async function beginRunFor(runAgentId: string, runId: string) {
    const token = await mintRunnerToken(runAgentId, runId);
    await suiteState.harness.sql`
        insert into agent_delivery (
            agent_id, server_id, active_run_id, active_run_chat_id, active_run_computer_id,
            active_run_model_id, active_run_reasoning_effort, active_run_runtime_id,
            accepted_at, dispatched_at
        )
        values (
            ${runAgentId}, ${suiteState.serverId}, ${runId}, ${suiteState.channelId}, ${computerId},
            'gpt-5.6-sol', 'medium', 'codex', now(), now()
        )
        on conflict (agent_id) do update set
            active_run_id = excluded.active_run_id,
            active_run_chat_id = excluded.active_run_chat_id,
            active_run_computer_id = excluded.active_run_computer_id,
            active_run_model_id = excluded.active_run_model_id,
            active_run_reasoning_effort = excluded.active_run_reasoning_effort,
            active_run_runtime_id = excluded.active_run_runtime_id,
            accepted_at = now(),
            dispatched_at = now()
    `;
    return token;
}

export async function addMember(subject: string) {
    const email = `${subject}@haus.test`;
    suiteState.harness.humans.setVerifiedEmails(subject, [email]);
    const { token } = await suiteState.owner.trpc.invitation.create.mutate({
        email,
        serverId: suiteState.serverId,
    });
    const client = await signIn(subject);
    await client.trpc.invitation.accept.mutate({ token });
    return client;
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
        suiteState.connection = await connectHausDatabase(suiteState.harness.databaseUrl);
        suiteState.owner = await signIn('user_provenance_owner');
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Provenance HQ',
            slug: 'provenance-hq',
        });
        suiteState.serverId = server.id;
        suiteState.channelId = server.channels[0].id;
        const [user] = (await suiteState.harness.sql`
        select id from users where auth_subject = 'user_provenance_owner'
    `) as { id: string }[];
        await suiteState.harness.sql`
        update server_memberships set handle = 'prov-owner'
        where server_id = ${suiteState.serverId} and user_id = ${user.id}
    `;
        await suiteState.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values (${computerId}, ${suiteState.serverId}, ${user.id}, ${credentialHash}, ${{ runtimes: [codexRuntime] }}::jsonb, 'healthy')
    `;
        suiteState.agentId = (await createAgent('Sage', 'sage')).id;
        suiteState.peerAgentId = (await createAgent('Peer', 'peer')).id;
        suiteState.anchorMessageId = (
            await suiteState.owner.trpc.chat.send.mutate({
                chatId: suiteState.channelId,
                content: 'Wire the deploy webhook to me',
                nonce: 'provenance_anchor',
                serverId: suiteState.serverId,
            })
        ).message.id;
        suiteState.bystander = await addMember('user_provenance_bystander');
        suiteState.outsider = await signIn('user_provenance_outsider');
        await suiteState.outsider.trpc.server.create.mutate({
            displayName: 'Outsider HQ',
            slug: 'provenance-outsider',
        });
        suiteState.runnerToken = await beginRun('run_provenance_1');
    });

    afterAll(async () => {
        suiteState.owner?.close();
        suiteState.bystander?.close();
        suiteState.outsider?.close();
        await suiteState.connection?.close();
        await suiteState.harness?.close();
    });
}
