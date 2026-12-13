import { expect, test } from 'bun:test';
import { AgentDelivery } from '../src/agent-delivery/delivery.ts';
import { readAgentSkillFile } from '../src/server-agents/agent-skill-file.ts';
import { importAgentSkill } from '../src/server-agents/import-agent-skill.ts';
import {
    makeConnections,
    computerId,
    credentialHash,
    codexRuntime,
    mintRunner,
    agentSend,
    agentGet,
    agentPost,
    suiteState,
} from './haus-agent-run.fixture.ts';
import { deliverHumanMessage } from './human-message.fixture.ts';
import { RecordingRunner } from './recording-runner.ts';

export function registerThePortedAgentReminderCases() {
    test('the ported Agent reminder flow schedules against a DM message and can manage it', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_reminder_1',
        });
        const anchor = await agentSend(minted.runnerToken, {
            content: 'Remember this exact DM.',
            nonce: 'agent_reminder_anchor_1',
            target: 'captain:@sage',
        });
        expect(anchor.status).toBe(200);

        const fireAt = new Date(Date.now() + 3_600_000).toISOString();
        const scheduled = await agentPost(minted.runnerToken, '/api/agent/reminders/schedule', {
            commandId: 'dm-reminder-schedule',
            fireAt,
            messageId: anchor.body.message?.id,
            title: 'Follow up on the DM',
        });
        expect(scheduled.status).toBe(200);
        expect(scheduled.body.reminder).toMatchObject({
            anchorTarget: 'captain:@sage',
            script: false,
            status: 'scheduled',
            title: 'Follow up on the DM',
        });
        const reminderId = scheduled.body.reminder?.id as string;
        const scheduledAgain = await agentPost(
            minted.runnerToken,
            '/api/agent/reminders/schedule',
            {
                commandId: 'dm-reminder-schedule',
                fireAt,
                messageId: anchor.body.message?.id,
                title: 'Follow up on the DM',
            }
        );
        expect(scheduledAgain.body.reminder).toEqual(scheduled.body.reminder);

        const listed = await agentGet(minted.runnerToken, '/api/agent/reminders', {
            status: 'scheduled',
        });
        expect(listed.status).toBe(200);
        expect(listed.body.reminders).toEqual(
            expect.arrayContaining([expect.objectContaining({ id: reminderId })])
        );

        const snoozeInput = {
            by: '2h',
            commandId: 'dm-reminder-snooze',
            expectedVersion: scheduled.body.reminder?.version,
            id: reminderId,
        };
        const snoozed = await agentPost(
            minted.runnerToken,
            '/api/agent/reminders/snooze',
            snoozeInput
        );
        expect(snoozed.status).toBe(200);
        expect(snoozed.body.reminder).toMatchObject({ id: reminderId, status: 'scheduled' });
        const snoozedAgain = await agentPost(
            minted.runnerToken,
            '/api/agent/reminders/snooze',
            snoozeInput
        );
        expect(snoozedAgain.body.reminder).toEqual(snoozed.body.reminder);

        const canceled = await agentPost(minted.runnerToken, '/api/agent/reminders/cancel', {
            commandId: 'dm-reminder-cancel',
            expectedVersion: snoozed.body.reminder?.version,
            id: reminderId,
        });
        expect(canceled.status).toBe(200);
        expect(canceled.body.reminder).toMatchObject({ id: reminderId, status: 'canceled' });
    });

    test('a revoked runner token can no longer speak as the Agent', async () => {
        const minted = await mintRunner({
            chatId: suiteState.captainChatId,
            runId: 'run_revoke_1',
        });
        const revoke = await fetch(new URL('/computer/runner/revoke', suiteState.harness.url), {
            body: JSON.stringify({ credentialHash, runnerId: minted.runnerId }),
            headers: { 'content-type': 'application/json' },
            method: 'POST',
        });
        expect(revoke.status).toBe(200);

        const blocked = await agentSend(minted.runnerToken, {
            content: 'Should not land.',
            nonce: 'agent_nonce_revoked',
            target: 'captain:@sage',
        });
        expect(blocked.status).toBe(401);
        expect(blocked.body.code).toBe('MISSING_TOKEN');
    });

    test('rejects a runner mint for an Agent on another Computer', async () => {
        const response = await fetch(new URL('/computer/runner/mint', suiteState.harness.url), {
            body: JSON.stringify({
                agentId: suiteState.agentId,
                chatId: suiteState.captainChatId,
                credentialHash: 'e'.repeat(64),
                runId: 'run_wrong_computer',
            }),
            headers: { 'content-type': 'application/json' },
            method: 'POST',
        });
        expect(response.status).toBe(403);
    });

    test('durable delivery sends one typed start, serializes per Agent, and needs an online runner', async () => {
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(
            suiteState.connection.db,
            makeConnections(),
            undefined,
            runner
        );

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: suiteState.agentId,
            chatId: suiteState.captainChatId,
            content: 'first',
            dedupeKey: 'msg_run_deliver_1',
            serverId: suiteState.serverId,
        });
        expect(runner.sent).toHaveLength(0);

        runner.attach(suiteState.agentId);
        await delivery.onRunnerReconnect();
        const starts = () => runner.starts();
        expect(starts()).toHaveLength(1);
        expect(starts()[0]).toMatchObject({
            modelId: 'gpt-5.6-sol',
            runtimeId: 'codex',
            type: 'start',
        });
        const runId = starts()[0]?.runId ?? '';
        await delivery.onAck({ agentId: suiteState.agentId, runId });

        await deliverHumanMessage(suiteState.connection.db, delivery, {
            agentId: suiteState.agentId,
            chatId: suiteState.captainChatId,
            content: 'second',
            dedupeKey: 'msg_run_deliver_2',
            serverId: suiteState.serverId,
        });
        expect(starts()).toHaveLength(1);
        expect(runner.framesOfType('notice')).not.toHaveLength(0);

        await delivery.onTurnSettled(computerId, {
            activity: { operations: [] },
            agentId: suiteState.agentId,
            endedAt: '2026-07-27T00:00:01.000Z',
            messageCount: 0,
            modelId: 'gpt-test',
            outputProduced: false,
            runId,
            runtimeId: 'codex',
            startedAt: '2026-07-27T00:00:00.000Z',
            status: 'completed',
            summary: 'ok',
            tokenUsage: null,
            type: 'turn',
        });
        expect(starts()).toHaveLength(2);
    });

    test('an Owner imports a Computer-reported host skill into exactly one assigned Agent', async () => {
        const sourceId = 'hsk_skillimport00000';
        await suiteState.harness.sql`
        update computers
        set reported_inventory = ${{
            importableSkills: [
                {
                    description: 'Release checks',
                    id: sourceId,
                    name: 'release-checks',
                    source: '~/.agents/skills/release-checks',
                },
            ],
            runtimes: [codexRuntime],
        }}::jsonb
        where id = ${computerId}
    `;
        const frames: Record<string, unknown>[] = [];
        let reportSent: (() => void) | undefined;
        const sent = new Promise<void>((resolve) => {
            reportSent = resolve;
        });
        const computers = makeConnections();
        computers.register(computerId, {
            ordinary: true,
            send: (frame) => {
                frames.push(frame as Record<string, unknown>);
                reportSent?.();
            },
            serverId: suiteState.serverId,
            updatePhase: 'idle',
        });
        const imported = importAgentSkill(
            suiteState.connection.db,
            computers,
            { subject: 'user_run_owner', id: suiteState.ownerUserId },
            { agentId: suiteState.agentId, serverId: suiteState.serverId, sourceId }
        );
        await sent;
        const requestId = String(frames[0]?.requestId);
        expect(frames[0]).toMatchObject({
            agentId: suiteState.agentId,
            sourceId,
            type: 'agent-skill-import',
        });
        computers.acceptSkillImport(computerId, {
            agentId: suiteState.agentId,
            requestId,
            sourceId,
            status: 'accepted',
            type: 'agent-skill-import-result',
            updatedAt: '2026-07-27T00:00:00.000Z',
        });
        expect(await imported).toEqual({ requestId, status: 'accepted' });
    });

    test('a Member cannot relay Agent skill file bytes through the Server', async () => {
        const memberUserId = 'usr_skillmember0000';
        await suiteState.harness.sql`
        insert into users (id, auth_subject)
        values (${memberUserId}, 'user_skill_member')
        on conflict do nothing
    `;
        await suiteState.harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_skillmember0000', ${suiteState.serverId}, ${memberUserId}, 'member')
        on conflict do nothing
    `;
        await expect(
            readAgentSkillFile(
                suiteState.connection.db,
                makeConnections(),
                { subject: 'user_skill_member', id: memberUserId },
                {
                    agentId: suiteState.agentId,
                    name: 'agent-browser',
                    serverId: suiteState.serverId,
                }
            )
        ).rejects.toThrow(/Owner or Admin/u);
    });
}
