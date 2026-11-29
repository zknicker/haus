import { expect } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import type { agentCreationFixture } from './agent-creation-fixture.ts';

export interface Crew {
    agentId: string;
    chatId: string;
    id: string;
    shortId: string;
}

interface RunnerCredential {
    token: string;
}

export function crewTasks(
    fixture: ReturnType<typeof agentCreationFixture>,
    captain: () => RunnerCredential
) {
    async function call(runner: RunnerCredential, path: string, body: unknown) {
        const response = await fetch(new URL(path, fixture.harness.url), {
            body: JSON.stringify(body),
            headers: {
                authorization: `Bearer ${runner.token}`,
                'content-type': 'application/json',
            },
            method: 'POST',
        });
        return {
            body: (await response.json()) as Record<string, unknown>,
            status: response.status,
        };
    }

    async function startCrew(brief: string, issue?: string) {
        const reply = await call(captain(), '/api/agent/tasks/start', {
            brief,
            issue,
            machine: fixture.computerId,
        });
        const { shortId } = reply.body.task as { shortId: string };
        const task = await fixture.owner.trpc.task.get.query({
            serverId: fixture.serverId,
            shortId,
        });
        const crew: Crew = {
            agentId: task.agentId ?? '',
            chatId: task.chatId ?? '',
            id: task.id,
            shortId: task.shortId,
        };
        return crew;
    }

    async function takeQueuedTurn(crew: Crew) {
        const runId = createOpaqueId('run');
        await fixture.harness.sql`
            insert into agent_run_triggers (server_id, agent_id, run_id, chat_id, source, work_id)
            select server_id, agent_id, ${runId}, chat_id, source, dedupe_key from agent_inbox
            where agent_id = ${crew.agentId} and state = 'queued'
            order by created_at limit 1
        `;
        await fixture.harness.sql`
            update agent_inbox set run_id = ${runId}, state = 'accepted', accepted_at = now()
            where agent_id = ${crew.agentId} and state = 'queued'
        `;
        return runId;
    }

    async function post(crew: Crew, runId: string, content: string) {
        const runner = await fixture.mintRunner(runId, crew.agentId, crew.chatId, false);
        const path = '/api/agent/messages/send';
        const target = `task:${crew.shortId}`;
        const first = await call(runner, path, { content, nonce: createOpaqueId('non'), target });
        const sent =
            'shownMessages' in first.body
                ? await call(runner, path, {
                      nonce: createOpaqueId('non'),
                      sendDraft: true,
                      target,
                  })
                : first;
        expect(sent.body).toMatchObject({ message: { id: expect.any(String) } });
    }

    async function readTask(crew: Crew) {
        return await fixture.owner.trpc.task.get.query({
            serverId: fixture.serverId,
            taskId: crew.id,
        });
    }

    return { call, post, readTask, startCrew, takeQueuedTurn };
}
