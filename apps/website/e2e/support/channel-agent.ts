import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createHomedAgent } from './project.ts';
import { assertOpaqueId, createClient, runPsql } from './server.ts';

export async function createChannelAgent(input: {
    captain?: 'Blippy' | 'Tiny';
    channelName: string;
    databaseUrl: string;
    serverId: string;
    slug: string;
    token: string;
}) {
    const agentCredentialHash = createHash('sha256').update(input.serverId).digest('hex');
    const agentComputerId = `cmp_${agentCredentialHash.slice(0, 16)}`;
    const owner = createClient(input.token);
    const server = await owner.server.bySlug.query({ slug: input.slug });
    const chatId = server.channels.find((channel) => channel.name === input.channelName)?.id;
    assertOpaqueId(chatId);
    const ownerUserId = runPsql(
        input.databaseUrl,
        "select id from users where id = 'usr_e2e_human'"
    );
    assertOpaqueId(ownerUserId);

    const inventory = {
        runtimes: [{ id: 'codex', label: 'Codex', models: [{ id: 'gpt-5.6-sol', label: 'Sol' }] }],
    };
    runPsql(
        input.databaseUrl,
        `insert into computers (id, server_id, attached_by_user_id, credential_hash, reported_inventory, health)
         values ('${agentComputerId}', '${input.serverId}', '${ownerUserId}', '${agentCredentialHash}', '${JSON.stringify(inventory)}'::jsonb, 'healthy')
         on conflict (id) do nothing`
    );
    const displayName = input.captain ?? 'Orbit';
    const file = input.captain === 'Tiny' ? 'tiny.png' : 'blippy.png';
    const created = await createHomedAgent(owner, {
        avatar: demoAvatar(file),
        computerId: agentComputerId,
        displayName,
        handle: displayName.toLowerCase(),
        modelId: 'gpt-5.6-sol',
        runtimeId: 'codex',
        serverId: input.serverId,
    });
    await owner.chat.addChannelMembers.mutate({
        agentIds: [created.agent.id],
        chatId,
        serverId: input.serverId,
    });
    await owner.agent.setCrewDefaults.mutate({
        agentId: created.agent.id,
        crewComputerId: agentComputerId,
        crewModel: null,
        serverId: input.serverId,
    });
    return {
        agentId: created.agent.id,
        chatId,
        computerId: agentComputerId,
        ownerUserId,
        ...(await chatRunner(
            created.agent.id,
            chatId,
            agentCredentialHash,
            `#${input.channelName}`
        )),
        asTask: async (task: {
            agentId: string | null;
            chatId: string | null;
            shortId: string;
        }) => {
            if (!task.agentId || !task.chatId) {
                throw new Error('Expected a Task with a chat.');
            }
            return await chatRunner(
                task.agentId,
                task.chatId,
                agentCredentialHash,
                `task:${task.shortId}`
            );
        },
    };
}

async function chatRunner(
    agentId: string,
    chatId: string,
    credentialHash: string,
    defaultTarget: string
) {
    const runnerToken = await mintAgentRunner(agentId, chatId, credentialHash);
    const agentPost = (path: string, body: unknown) =>
        fetch(`${hausOrigin()}${path}`, {
            body: JSON.stringify(body),
            headers: {
                authorization: `Bearer ${runnerToken}`,
                'content-type': 'application/json',
            },
            method: 'POST',
        });

    return {
        ask: async (input: {
            addresseeHandle: string;
            question: string;
            evidence: string;
            nonce: string;
            options: string[];
            recommendedIndex: number;
        }) => {
            const history = await fetch(
                `${hausOrigin()}/api/agent/history?target=${encodeURIComponent(defaultTarget)}`,
                {
                    headers: { authorization: `Bearer ${runnerToken}` },
                }
            );
            if (!history.ok) {
                throw new Error(`Decision fixture cannot read chat (${history.status})`);
            }
            const response = await agentPost('/api/agent/decisions', {
                ...input,
                target: defaultTarget,
            });
            if (!response.ok) {
                throw new Error(
                    `Decision fixture failed (${response.status}): ${await response.text()}`
                );
            }
        },
        send: async (content: string, nonce: string, target = defaultTarget) => {
            const post = async () => {
                const response = await agentPost('/api/agent/messages/send', {
                    content,
                    nonce,
                    target,
                });
                return {
                    payload: (await response.json()) as {
                        message?: { id: string };
                        state?: string;
                    },
                    response,
                };
            };
            let { payload, response } = await post();
            if (response.status === 200 && payload.state === 'held') {
                ({ payload, response } = await post());
            }
            if (response.status !== 200 || payload.state !== 'sent' || !payload.message) {
                throw new Error(
                    `The mention fixture could not post as its Agent: ${response.status} ${JSON.stringify(payload)}`
                );
            }
            return payload.message.id;
        },
        startTask: async (task: {
            brief?: string;
            from?: string;
            issue?: string;
            target?: string;
            title: string;
        }) => {
            const start = async () => {
                const response = await agentPost('/api/agent/tasks/start', {
                    brief: task.brief ?? (task.issue ? undefined : task.title),
                    issue: task.issue,
                    from: task.from,
                    target: task.target ?? defaultTarget,
                    title: task.title,
                });
                const payload = (await response.json()) as {
                    state?: string;
                    target?: string;
                    task?: { shortId: string };
                };
                return { payload, response };
            };
            let { payload, response } = await start();
            if (response.status === 200 && payload.state === 'held') {
                ({ payload, response } = await start());
            }
            if (response.status !== 200 || !(payload.task && payload.target)) {
                throw new Error(
                    `The Task fixture could not start as its Agent: ${response.status} ${JSON.stringify(payload)}`
                );
            }
            return { shortId: payload.task.shortId, target: payload.target };
        },
    };
}

async function mintAgentRunner(agentId: string, chatId: string, credentialHash: string) {
    const response = await fetch(`${hausOrigin()}/computer/runner/mint`, {
        body: JSON.stringify({
            agentId,
            chatId,
            credentialHash,
            runId: `run_${agentId}`,
        }),
        headers: { 'content-type': 'application/json' },
        method: 'POST',
    });
    if (!response.ok) {
        throw new Error(`The mention fixture could not mint a runner: ${response.status}`);
    }
    return ((await response.json()) as { runnerToken: string }).runnerToken;
}

function hausOrigin() {
    return `http://127.0.0.1:${process.env.HAUS_SERVER_PORT}`;
}

export function demoAvatar(file: 'blippy.png' | 'tiny.png' | 'owner.jpg') {
    return {
        bytesBase64: readFileSync(
            new URL(`../../../server/src/development/seed-avatars/${file}`, import.meta.url)
        ).toString('base64'),
        mediaType: file === 'owner.jpg' ? ('image/jpeg' as const) : ('image/png' as const),
    };
}
