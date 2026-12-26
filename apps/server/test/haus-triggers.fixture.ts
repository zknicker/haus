import { afterAll, beforeAll } from 'bun:test';
import { createHomedAgent } from './agent-home.fixture.ts';
import { joinTestChannel } from './channel.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestServer } from './server.fixture.ts';

interface SuiteState {
    agentId: string;
    anchorMessageId: string;
    channelId: string;
    harness: HausServerHarness;
    owner: HausClient;
    runnerToken: string;
    serverId: string;
}

export const suiteState: SuiteState = {} as SuiteState;

export const computerId = 'cmp_triggerhost0001x';

export const credentialHash = 'e'.repeat(64);

export const codexRuntime = {
    id: 'codex',
    label: 'Codex',
    models: [{ id: 'gpt-5.6-sol', label: 'Sol' }],
};

export async function createTrigger(
    title: string,
    options: { instruction?: string; messageId?: string } = {}
) {
    return await agentRequest('POST', '/api/agent/triggers', {
        ...(options.instruction ? { instruction: options.instruction } : {}),
        messageId: options.messageId ?? suiteState.anchorMessageId,
        title,
    });
}

export async function fire(
    triggerId: string,
    options: {
        contentType?: string;
        idempotencyKey?: string;
        payload?: string | Uint8Array;
        secret?: string | null;
    }
) {
    const response = await fetch(new URL(`/api/triggers/${triggerId}`, suiteState.harness.url), {
        body: options.payload ?? '',
        headers: {
            ...(options.secret ? { authorization: `Bearer ${options.secret}` } : {}),
            ...(options.contentType ? { 'content-type': options.contentType } : {}),
            ...(options.idempotencyKey ? { 'idempotency-key': options.idempotencyKey } : {}),
        },
        method: 'POST',
    });
    return {
        body: (await response.json()) as {
            code?: string;
            duplicate?: boolean;
            fireId?: string;
            triggerId?: string;
            type?: string;
        },
        retryAfter: response.headers.get('retry-after'),
        status: response.status,
    };
}

export async function agentRequest(method: 'GET' | 'POST', path: string, body?: unknown) {
    const response = await fetch(new URL(path, suiteState.harness.url), {
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        headers: {
            authorization: `Bearer ${suiteState.runnerToken}`,
            ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        method,
    });
    return {
        body: (await response.json()) as {
            code?: string;
            curl?: string;
            secret?: string;
            trigger?: Record<string, unknown> & { id?: string };
            triggers?: Array<Record<string, unknown> & { id?: string }>;
            url?: string;
        },
        status: response.status,
    };
}

export async function sendAnchor(chatId: string, content: string, nonce: string) {
    const sent = await suiteState.owner.trpc.chat.send.mutate({
        chatId,
        content,
        nonce,
        serverId: suiteState.serverId,
    });
    return sent.message.id;
}

export async function mintRunner(runId: string) {
    const response = await fetch(new URL('/computer/runner/mint', suiteState.harness.url), {
        body: JSON.stringify({
            agentId: suiteState.agentId,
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
    return (await response.json()) as { runnerId: string; runnerToken: string };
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
        suiteState.owner = await signIn('user_trigger_owner');
        const server = await createTestServer(suiteState.owner, {
            displayName: 'Trigger HQ',
            slug: 'trigger-hq',
        });
        suiteState.serverId = server.id;
        suiteState.channelId = server.channels[0].id;
        const [user] = (await suiteState.harness.sql`
        select id from users where auth_subject = 'user_trigger_owner'
    `) as { id: string }[];
        await suiteState.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values (${computerId}, ${suiteState.serverId}, ${user.id}, ${credentialHash}, ${{ runtimes: [codexRuntime] }}::jsonb, 'healthy')
    `;
        const created = await createHomedAgent(suiteState.owner, {
            computerId,
            displayName: 'Sage',
            handle: 'sage',
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            serverId: suiteState.serverId,
        });
        suiteState.agentId = created.agent.id;
        await joinTestChannel(suiteState.harness.sql, {
            agentIds: [suiteState.agentId],
            chatId: suiteState.channelId,
            serverId: suiteState.serverId,
        });
        suiteState.anchorMessageId = await sendAnchor(
            suiteState.channelId,
            'Wire the deploy webhook to me',
            'trigger_anchor'
        );
        suiteState.runnerToken = (await mintRunner('run_trigger_1')).runnerToken;
    });

    afterAll(async () => {
        suiteState.owner?.close();
        await suiteState.harness?.close();
    });
}
