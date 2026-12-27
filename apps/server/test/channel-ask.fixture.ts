import { afterAll, beforeAll } from 'bun:test';
import type { AgentSendInput } from '@haus/api';
import { buildInboxItems } from '../src/agent-delivery/inbox-items.ts';
import {
    listInboxItemsByDedupeKeys,
    listQueuedMessageItems,
    markInboxItemsNoticed,
} from '../src/agent-delivery/store.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';

interface ReadMessage {
    asked_in?: { message_id: string; target: string };
    id: string;
}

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
        openRun,
        personAsks,
        personPosts,
        post,
        pull,
        read,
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

    async function openRun(handle: string) {
        const run = await startRun(handle);
        const agentId = agents[handle] ?? '';
        const queued = await listQueuedMessageItems(connection.db, agentId, 40);
        await markInboxItemsNoticed(connection.db, {
            agentId,
            initial: true,
            itemIds: queued.map(({ id }) => id),
            runId: run.runId,
        });
        const opening = await buildInboxItems(connection.db, queued, agentId);
        const shown = await fixture.post('/api/agent/events/visible', run, {
            composed: true,
            messages: opening.map(({ chatId, id, sequence }) => ({ chatId, id, sequence })),
        });
        if (shown.status !== 200) {
            throw new Error(JSON.stringify(shown.body));
        }
        return { opening, run };
    }

    async function read(run: { token: string }, target: string) {
        const url = new URL('/api/agent/history', fixture.harness.url);
        url.searchParams.set('target', target);
        const response = await fetch(url, { headers: { authorization: `Bearer ${run.token}` } });
        const { messages } = (await response.json()) as { messages: ReadMessage[] };
        return messages.map(readRow);
    }

    async function pull(run: { token: string }) {
        const response = await fetch(new URL('/api/agent/events', fixture.harness.url), {
            headers: { authorization: `Bearer ${run.token}` },
        });
        const { messages } = (await response.json()) as {
            messages: { message: ReadMessage; target: string }[];
        };
        return messages.map(({ message, target }) => ({ ...readRow(message), target }));
    }

    async function post(
        run: { token: string },
        input: Partial<AgentSendInput> & { target: string }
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
            shownMessages?: ReadMessage[];
            state?: string;
        };
        return {
            code: body.code,
            id: typeof body.message === 'object' ? body.message.id : '',
            message: typeof body.message === 'string' ? body.message : undefined,
            shown: body.shownMessages?.map(readRow),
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

function readRow({ asked_in: askedIn, id }: ReadMessage) {
    return {
        askedIn: askedIn ? { messageId: askedIn.message_id, target: askedIn.target } : null,
        id,
    };
}
