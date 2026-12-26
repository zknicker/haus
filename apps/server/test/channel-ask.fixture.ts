import { afterAll, beforeAll } from 'bun:test';
import type { AgentInboxItem, AgentSendInput } from '@haus/api';
import { buildInboxItems } from '../src/agent-delivery/inbox-items.ts';
import { listInboxItemsByDedupeKeys } from '../src/agent-delivery/store.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';

type AskedIn = NonNullable<AgentInboxItem['askedIn']>;

export function channelAskFixture() {
    const fixture = agentCreationFixture();
    const agents: Record<string, string> = {};
    let connection: HausConnection;

    beforeAll(async () => {
        connection = await connectHausDatabase(fixture.harness.databaseUrl);
        for (const handle of ['forge', 'sentry', 'zero']) {
            agents[handle] = await fixture.createAgent(handle, handle);
        }
    });

    afterAll(async () => {
        await connection?.close();
    });

    return {
        agents,
        channelOf,
        fixture,
        get connection() {
            return connection;
        },
        itemsOf,
        personAsks,
        personPosts,
        post,
        pull,
        readCause,
        startIdleRun,
        startRun,
    };

    async function channelOf(name: string, handles: string[]) {
        const channel = await createTestChannel(fixture.owner, {
            agentIds: handles.map((handle) => agents[handle] ?? ''),
            name,
            serverId: fixture.serverId,
        });
        return { chatId: channel.id, target: `#${name}` };
    }

    async function personAsks(handle: string, content: string) {
        const sent = await fixture.owner.trpc.chat.send.mutate({
            agentId: agents[handle] ?? '',
            content,
            nonce: createOpaqueId('n'),
            serverId: fixture.serverId,
            targetKind: 'captain',
        });
        return sent.message;
    }

    async function personPosts(chatId: string, content: string, replyToMessageId?: string) {
        const sent = await fixture.owner.trpc.chat.send.mutate({
            chatId,
            content,
            nonce: createOpaqueId('n'),
            replyToMessageId,
            serverId: fixture.serverId,
        });
        return sent.message;
    }

    async function startRun(handle: string) {
        const runId = createOpaqueId('run');
        const agentId = agents[handle] ?? '';
        const run = await fixture.mintRunner(runId, agentId, fixture.channelId, false);
        await fixture.harness.sql`
            insert into agent_delivery (
                agent_id, server_id, active_run_id, active_run_chat_id, active_run_computer_id,
                active_run_model_id, active_run_reasoning_effort, active_run_runtime_id,
                accepted_at, dispatched_at
            )
            values (
                ${agentId}, ${fixture.serverId}, ${runId}, ${fixture.channelId},
                ${fixture.computerId}, 'gpt-5.6-sol', 'medium', 'codex', now(), now()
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
        return run;
    }

    async function startIdleRun(handle: string) {
        await pull(await startRun(handle));
        return await startRun(handle);
    }

    async function pull(run: { token: string }) {
        const response = await fetch(new URL('/api/agent/events', fixture.harness.url), {
            headers: { authorization: `Bearer ${run.token}` },
        });
        const { messages } = (await response.json()) as {
            messages: { askedIn?: AskedIn; message: { id: string }; target: string }[];
        };
        return messages.map(({ askedIn, message, target }) => ({
            askedIn: askedIn ?? null,
            id: message.id,
            target,
        }));
    }

    async function post(
        run: { token: string },
        input: Partial<AgentSendInput> & { content: string; target: string }
    ) {
        const response = await fetch(new URL('/api/agent/messages/send', fixture.harness.url), {
            body: JSON.stringify({ nonce: createOpaqueId('n'), ...input }),
            headers: {
                authorization: `Bearer ${run.token}`,
                'content-type': 'application/json',
            },
            method: 'POST',
        });
        const body = (await response.json()) as {
            code?: string;
            message?: string | { id: string };
            state?: string;
        };
        return {
            code: body.code,
            id: typeof body.message === 'object' ? body.message.id : '',
            message: typeof body.message === 'string' ? body.message : undefined,
            state: body.state,
            status: response.status,
        };
    }

    async function readCause(messageId: string) {
        const [cause] = (await fixture.harness.sql`
            select kind, attribution, asked_message_id
            from message_causes where message_id = ${messageId}
        `) as { asked_message_id: string | null; attribution: string; kind: string }[];
        return cause ?? null;
    }

    async function itemsOf(handle: string, messageId: string) {
        const agentId = agents[handle] ?? '';
        const [row] = (await fixture.harness.sql`
            select run_id from agent_inbox
            where agent_id = ${agentId} and dedupe_key = ${messageId}
        `) as { run_id: string | null }[];
        const runId = row?.run_id ?? createOpaqueId('run');
        await fixture.harness.sql`
            update agent_inbox set run_id = ${runId}
            where agent_id = ${agentId} and dedupe_key = ${messageId}
        `;
        const rows = await listInboxItemsByDedupeKeys(connection.db, {
            agentId,
            dedupeKeys: [messageId],
            runId,
        });
        return await buildInboxItems(connection.db, rows, agentId);
    }
}
