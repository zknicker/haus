import { afterAll, beforeAll, describe, expect, test } from 'bun:test';
import { assertEvalCleanupAllowed } from '../src/haus-api/dev/cleanup-eval-chats.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestProject } from './project.fixture.ts';
import { createTestServer } from './server.fixture.ts';
import { startTestTask } from './task-place.fixture.ts';

let harness: HausServerHarness | undefined;
let owner: HausClient | undefined;
let outsider: HausClient | undefined;
let signedOut: HausClient | undefined;

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = createHausClient(
        harness,
        await harness.humans.mintSessionToken('user_eval_cleanup_owner')
    );
    outsider = createHausClient(
        harness,
        await harness.humans.mintSessionToken('user_eval_cleanup_outsider')
    );
    signedOut = createHausClient(harness);
});

afterAll(async () => {
    owner?.close();
    outsider?.close();
    signedOut?.close();
    await harness?.close();
});

describe('dev.cleanupEvalChats', () => {
    test('is unavailable in production and away from localhost', () => {
        expect(() =>
            assertEvalCleanupAllowed('localhost:8080', { nodeEnvironment: 'production' })
        ).toThrow('unavailable in production');
        expect(() =>
            assertEvalCleanupAllowed('haus.example.com', { nodeEnvironment: 'test' })
        ).toThrow('available only from localhost');
    });

    test('requires authentication and membership in the requested Server', async () => {
        if (!(owner && outsider && signedOut)) {
            throw new Error('Expected Server test clients.');
        }
        const server = await createTestServer(owner, {
            displayName: 'Eval Cleanup Access',
            slug: 'eval-cleanup-access',
        });
        await outsider.trpc.server.create.mutate({
            displayName: 'Outsider Root',
            slug: 'eval-cleanup-outsider',
        });

        await expect(
            signedOut.trpc.dev.cleanupEvalChats.mutate({
                chatIds: [server.channels[0].id],
                projectIds: [],
                serverId: server.id,
            })
        ).rejects.toMatchObject({ data: { code: 'UNAUTHORIZED' } });
        await expect(
            outsider.trpc.dev.cleanupEvalChats.mutate({
                chatIds: [server.channels[0].id],
                projectIds: [],
                serverId: server.id,
            })
        ).rejects.toMatchObject({ data: { code: 'FORBIDDEN' } });
    });

    test('moves an Agent homed in a cleaned Project to the oldest other open Project', async () => {
        if (!(harness && owner)) {
            throw new Error('Expected Server test harness and owner client.');
        }
        const server = await createTestServer(owner, {
            displayName: 'Eval Cleanup Homes',
            slug: 'eval-cleanup-homes',
        });
        const keeper = await createTestProject(owner, { name: 'keeper', serverId: server.id });
        const evalProject = await createTestProject(owner, {
            name: 'eval-homed',
            serverId: server.id,
        });
        await harness.sql`
            insert into agents (id, server_id, handle, display_name, home_timezone, home_project_id)
            values ('agt_eval_homed', ${server.id}, 'eval-homed', 'Eval Homed', 'UTC', ${evalProject.id})
        `;

        await expect(
            owner.trpc.dev.cleanupEvalChats.mutate({
                chatIds: [],
                projectIds: [evalProject.id],
                serverId: server.id,
            })
        ).resolves.toEqual({ deletedChatIds: [], deletedProjectIds: [evalProject.id] });
        expect(
            await harness.sql`select home_project_id from agents where id = 'agt_eval_homed'`
        ).toEqual([{ home_project_id: keeper.id }]);
    });

    test('deletes only explicit chats from the requested Server and cascades their rows', async () => {
        if (!(harness && owner)) {
            throw new Error('Expected Server test harness and owner client.');
        }
        const server = await createTestServer(owner, {
            displayName: 'Eval Cleanup Target',
            slug: 'eval-cleanup-target',
        });
        const otherServer = await createTestServer(owner, {
            displayName: 'Eval Cleanup Other',
            slug: 'eval-cleanup-other',
        });
        const parentChatId = server.channels[0].id;
        const otherChatId = otherServer.channels[0].id;
        const anchor = await owner.trpc.chat.send.mutate({
            chatId: parentChatId,
            content: 'Temporary eval anchor',
            nonce: 'eval-cleanup-anchor',
            serverId: server.id,
        });
        await owner.trpc.chat.send.mutate({
            chatId: parentChatId,
            content: 'Temporary eval reply',
            nonce: 'eval-cleanup-reply',
            serverId: server.id,
            replyToMessageId: anchor.message.id,
        });
        const agentId = 'agt_eval_cleanup';
        const reminderId = 'rem_eval_cleanup';
        const home = await createTestProject(owner, { name: 'eval-home', serverId: server.id });
        await harness.sql`
            insert into agents (id, server_id, handle, display_name, home_timezone, home_project_id)
            values (${agentId}, ${server.id}, 'eval-cleanup', 'Eval Cleanup', 'UTC', ${home.id})
        `;
        await harness.sql`
            insert into reminders (
                id, server_id, owner_agent_id, anchor_chat_id, anchor_message_id,
                title, fire_at, timezone, status, created_at, updated_at
            )
            values (
                ${reminderId}, ${server.id}, ${agentId}, ${parentChatId}, ${anchor.message.id},
                'Temporary eval reminder', now() + interval '1 hour', 'UTC', 'scheduled', now(), now()
            )
        `;
        await harness.sql`
            insert into triggers
                (id, server_id, owner_agent_id, anchor_chat_id, anchor_message_id, kind,
                 secret_hash, status, title, created_at, updated_at, deleted_at)
            values
                ('trg_eval_cleanup_live', ${server.id}, ${agentId}, ${parentChatId},
                 ${anchor.message.id}, 'webhook', 'hash-live', 'armed', 'Live', now(), now(), null),
                ('trg_eval_cleanup_gone', ${server.id}, ${agentId}, ${parentChatId},
                 null, 'webhook', 'hash-gone', 'disabled', 'Gone', now(), now(), now())
        `;

        await expect(
            owner.trpc.dev.cleanupEvalChats.mutate({
                chatIds: [parentChatId, otherChatId],
                projectIds: [],
                serverId: server.id,
            })
        ).resolves.toEqual({ deletedChatIds: [parentChatId], deletedProjectIds: [] });

        const deletedChats = await harness.sql`
            select id from chats
            where server_id = ${server.id}
              and id = ${parentChatId}
        `;
        const deletedMessages = await harness.sql`
            select id from chat_messages
            where server_id = ${server.id}
              and chat_id = ${parentChatId}
        `;
        const deletedReminders = await harness.sql`
            select id from reminders
            where server_id = ${server.id} and id = ${reminderId}
        `;
        const deletedTriggers = await harness.sql`
            select id from triggers
            where server_id = ${server.id}
              and id in ('trg_eval_cleanup_live', 'trg_eval_cleanup_gone')
        `;
        const [preservedOtherChat] = await harness.sql`
            select id from chats
            where server_id = ${otherServer.id} and id = ${otherChatId}
        `;

        expect(deletedChats).toHaveLength(0);
        expect(deletedMessages).toHaveLength(0);
        expect(deletedReminders).toHaveLength(0);
        expect(deletedTriggers).toHaveLength(0);
        expect(preservedOtherChat?.id).toBe(otherChatId);
    });

    test('deletes a Project with its Tasks and their Chats, and leaves channels alone', async () => {
        if (!(harness && owner)) {
            throw new Error('Expected Server test harness and owner client.');
        }
        const server = await createTestServer(owner, {
            displayName: 'Eval Cleanup Tasks',
            slug: 'eval-cleanup-tasks',
        });
        const project = await createTestProject(owner, {
            name: 'eval-tasks',
            serverId: server.id,
        });
        const channelId = server.channels[0].id;
        const task = await startTestTask(harness, owner, {
            channelId,
            projectId: project.id,
            serverId: server.id,
            title: 'Eval Task',
        });
        await owner.trpc.chat.send.mutate({
            chatId: task.chatId,
            content: 'Progress inside the Task',
            nonce: 'eval-cleanup-task-progress',
            serverId: server.id,
        });

        const result = await owner.trpc.dev.cleanupEvalChats.mutate({
            chatIds: [],
            projectIds: [project.id],
            serverId: server.id,
        });

        expect(result).toEqual({ deletedChatIds: [], deletedProjectIds: [project.id] });
        expect(
            await harness.sql`select id from chats where id in (${channelId}, ${task.chatId})`
        ).toEqual([{ id: channelId }]);
        await expect(
            owner.trpc.task.get.query({ serverId: server.id, taskId: task.id })
        ).rejects.toThrow('No task exists with that id on this Server.');
    });
});
