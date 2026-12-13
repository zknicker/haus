import { afterAll, beforeAll } from 'bun:test';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { makeMcpIconResolver } from '../src/server-mcp/icons.ts';
import { createHomedAgent } from './agent-home.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { invokeMcp } from './mcp-client.ts';
import { registerServerRuntime, registerTestConnections } from './test-computer-connections.ts';

interface SuiteState {
    harness: HausServerHarness;
    owner: HausClient;
    connection: HausConnection;
    serverId: string;
    ownerUserId: string;
    agentId: string;
    captainChatId: string;
}

export const suiteState: SuiteState = {} as SuiteState;

export const makeConnections = registerTestConnections();

export const serverEffectRuntime = registerServerRuntime();

export const mcpIconResolver = makeMcpIconResolver(serverEffectRuntime);

export const computerId = 'cmp_rrrrrrrrrrrrrrrr';

export const credentialHash = 'd'.repeat(64);

export const codexRuntime = {
    id: 'codex',
    label: 'Codex',
    models: [{ id: 'gpt-5.6-sol', label: 'Sol' }],
};

export async function mintRunner(input: { agentId?: string; chatId: string; runId: string }) {
    const response = await fetch(new URL('/computer/runner/mint', suiteState.harness.url), {
        body: JSON.stringify({
            agentId: input.agentId ?? suiteState.agentId,
            chatId: input.chatId,
            credentialHash,
            runId: input.runId,
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    if (!response.ok) {
        throw new Error(`mint failed: ${response.status}`);
    }
    return (await response.json()) as { runnerId: string; runnerToken: string };
}

export const invokeAgentMcp = (token: string, body: Parameters<typeof invokeMcp>[2]) =>
    invokeMcp(suiteState.harness.url, token, body);

export async function agentSend(
    token: string,
    body: {
        attachmentIds?: string[];
        compositionId?: string;
        content?: string;
        continueAnyway?: boolean;
        nonce: string;
        sendDraft?: boolean;
        target: string;
    }
) {
    const response = await fetch(new URL('/api/agent/messages/send', suiteState.harness.url), {
        body: JSON.stringify(body),
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    const payload = (await response.json()) as {
        code?: string;
        continueAnywaySuggested?: boolean;
        formalMentionCount?: number;
        message?: {
            attachments: Record<string, unknown>[];
            chat_id: string;
            content: string;
            id: string;
            sender: unknown;
        };
        recentUnread?: unknown[];
        reholdCount?: number;
        shownMessages?: Record<string, unknown>[];
        state?: string;
    };
    return { body: payload, status: response.status };
}

export async function agentGet(token: string, path: string, query: Record<string, string>) {
    const url = new URL(path, suiteState.harness.url);
    for (const [name, value] of Object.entries(query)) {
        url.searchParams.set(name, value);
    }
    const response = await fetch(url, {
        headers: { authorization: `Bearer ${token}` },
    });
    return {
        body: (await response.json()) as {
            code?: string;
            channels?: Record<string, unknown>[];
            attachment?: Record<string, unknown>;
            message?: Record<string, unknown>;
            members?: Record<string, unknown>[];
            messages?: Array<Record<string, unknown> & { attachments?: unknown; id?: string }>;
            profile?: Record<string, unknown>;
            reminders?: Record<string, unknown>[];
            rows?: Array<Record<string, unknown> & { chatId?: string; mentioned?: boolean }>;
            claims?: Record<string, unknown>[];
            task_follow_reactivated_message_ids?: string[];
        },
        status: response.status,
    };
}

export async function agentPost(token: string, path: string, body: Record<string, unknown>) {
    const response = await fetch(new URL(path, suiteState.harness.url), {
        body: JSON.stringify(body),
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        method: 'POST',
    });
    return {
        body: (await response.json()) as {
            code?: string;
            joined?: boolean;
            left?: boolean;
            attachment?: Record<string, unknown>;
            message?: Record<string, unknown>;
            profile?: Record<string, unknown>;
            reminder?: Record<string, unknown>;
            results?: Record<string, unknown>[];
            target?: string;
            claim?: Record<string, unknown>;
            claims?: Array<{
                message: { id: string };
                number: number;
            }>;
            unfollowed?: boolean;
        },
        status: response.status,
    };
}

export async function signIn(subject: string) {
    const token = await suiteState.harness.humans.mintSessionToken(subject);
    return createHausClient(suiteState.harness, token);
}

export async function readUserId(subject: string) {
    const rows = (await suiteState.harness.sql`
        select id from users where auth_subject = ${subject}
    `) as { id: string }[];
    return rows[0].id;
}

export function registerSuiteLifecycle() {
    beforeAll(async () => {
        suiteState.harness = await startHausServerHarness();
        suiteState.connection = await connectHausDatabase(suiteState.harness.databaseUrl);
        suiteState.owner = await signIn('user_run_owner');

        const server = await suiteState.owner.trpc.server.create.mutate({
            displayName: 'Run HQ',
            slug: 'run-hq',
        });
        suiteState.serverId = server.id;
        suiteState.ownerUserId = await readUserId('user_run_owner');
        await suiteState.owner.trpc.member.updateProfile.mutate({
            description: null,
            displayName: 'Ada',
            handle: 'ada',
            serverId: suiteState.serverId,
        });

        await suiteState.harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
        values (${computerId}, ${suiteState.serverId}, ${suiteState.ownerUserId}, ${credentialHash}, ${{ runtimes: [codexRuntime] }}::jsonb, 'healthy')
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
        suiteState.captainChatId = (
            await openCaptainChat(suiteState.owner, {
                agentId: suiteState.agentId,
                serverId: suiteState.serverId,
            })
        ).id;
        await suiteState.harness.sql`
        update computers
        set reported_inventory = ${{
            agentSkills: [
                {
                    agentId: suiteState.agentId,
                    skills: [
                        {
                            description: 'Drive a browser.',
                            hash: 'a'.repeat(64),
                            modifiedAt: '2026-07-28T00:00:00.000Z',
                            name: 'agent-browser',
                        },
                    ],
                },
            ],
            runtimes: [codexRuntime],
        }}::jsonb
        where id = ${computerId}
    `;
    });

    afterAll(async () => {
        suiteState.owner.close();
        await suiteState.connection.close();
        await suiteState.harness.close();
    });
}
