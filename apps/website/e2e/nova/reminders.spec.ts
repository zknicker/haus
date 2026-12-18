import { randomBytes, randomUUID } from 'node:crypto';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { assertOpaqueId, captainRow, openChannel } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    sqlString,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

interface NovaReminders {
    agentId: string;
    reminderId: string;
    reminderTitle: string;
    scheduleSummary: string;
    fireId: string;
    answerChatId: string;
    answerMessageId: string;
    renderedAnswer: string;
    scheduledIds: string[];
    historyFireIds: string[];
    detail: string;
    executionDetail: string;
    dialogLabel: string;
    listLabel: string;
    historyLabel: string;
    retention: string;
    keyboard: boolean;
    escapeCloses: boolean;
    tabLoop: boolean;
    answerFocused: boolean;
}

const opaque = (prefix: string) => {
    const id = `${prefix}_${randomBytes(12).toString('base64url')}`;
    assertOpaqueId(id);
    return id;
};

parity('agent.reminders', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const { chatId, client, serverId, sql } = fixture;
        const agents = await client.agent.list.query({ serverId });
        const agent = agents.find((candidate) => candidate.captainChatId);
        if (!agent?.captainChatId) {
            throw new Error('The dev Server has no Captain with a chat.');
        }
        const captainChatId = agent.captainChatId;
        assertOpaqueId(agent.id);
        assertOpaqueId(captainChatId);

        const anchor = await fixture.send(`Watch the launch ${randomUUID()}`);
        const title = `Launch watch ${randomUUID().slice(0, 6)}`;
        const answerContent = `Launch looks clean ${randomUUID()}`;
        const reminderId = opaque('rem');
        const canceledId = opaque('rem');
        const fireId = opaque('fir');
        const answerId = opaque('msg');
        sql(`begin;
            insert into chat_messages (id, server_id, chat_id, sequence, author_agent_id, content, nonce, created_at)
            select ${sqlString(answerId)}, server_id, id, last_message_sequence + 1, ${sqlString(agent.id)},
              ${sqlString(answerContent)}, ${sqlString(randomUUID())}, now() - interval '1 hour'
            from chats where id = ${sqlString(captainChatId)} and server_id = '${serverId}';
            update chats set last_message_sequence = last_message_sequence + 1
            where id = ${sqlString(captainChatId)} and server_id = '${serverId}';
            insert into reminders (id, server_id, owner_agent_id, title, description, anchor_chat_id,
              anchor_message_id, fire_at, repeat, timezone, script, status, version, created_at, updated_at)
            values (${sqlString(reminderId)}, '${serverId}', ${sqlString(agent.id)}, ${sqlString(title)},
              'Check the launch dashboard and flag anything unusual.', '${chatId}', ${sqlString(anchor.id)},
              '2099-07-27T13:00:00.000Z', 'daily@09:00', 'America/New_York', null, 'scheduled', 1,
              now() - interval '2 days', now() - interval '2 days'),
            (${sqlString(canceledId)}, '${serverId}', ${sqlString(agent.id)}, 'Retired watch', null, '${chatId}',
              ${sqlString(anchor.id)}, '2099-07-28T13:00:00.000Z', null, 'America/New_York', null, 'canceled', 2,
              now() - interval '2 days', now() - interval '1 day');
            insert into reminder_fires (id, server_id, reminder_id, fired_at, scheduled_for, has_script,
              script_exit_code, script_timed_out, outcome)
            values (${sqlString(fireId)}, '${serverId}', ${sqlString(reminderId)}, now() - interval '1 hour',
              now() - interval '1 hour', false, null, false, 'woke');
            insert into message_causes (message_id, server_id, kind, attribution, reminder_id, reminder_fire_id,
              title, summary, fired_at, owner_agent_id, anchor_chat_id)
            values (${sqlString(answerId)}, '${serverId}', 'reminder_fire', 'explicit', ${sqlString(reminderId)},
              ${sqlString(fireId)}, ${sqlString(title)}, 'Daily', now() - interval '1 hour', ${sqlString(agent.id)},
              '${chatId}');
            commit;`);
        const readReminder = () =>
            sql(
                `select status || ':' || version from reminders where id = ${sqlString(reminderId)}`
            );
        expect(readReminder()).toBe('scheduled:1');

        await page.reload();
        await openChannel(page, 'all');
        await captainRow(page, agent.displayName).click();
        const panel = page.getByRole('complementary', { name: 'Captain panel' });
        await panel
            .getByRole('grid', { name: 'Setup' })
            .getByRole('row', { name: 'All settings', exact: true })
            .click();
        await panel
            .getByRole('grid', { name: 'All settings' })
            .getByRole('row', { name: 'Automations', exact: true })
            .click();
        const row = panel.getByRole('row', { name: new RegExp(title, 'u') });
        await expect(row).toBeVisible();
        await expect(panel.getByText('Retired watch', { exact: true })).toHaveCount(0);
        await row.click();
        const sheet = page.getByRole('dialog');
        await expect(sheet.getByRole('heading', { name: title })).toBeVisible();
        await expect(sheet.getByText('Recurring reminder', { exact: true })).toBeVisible();
        await sheet.getByText('Close', { exact: true }).press('Enter');
        await expect(sheet).toHaveCount(0);

        await panel.getByRole('button', { name: 'Automation history' }).click();
        await page.getByRole('menuitem', { name: 'Reminder history' }).click();
        const drawer = page.getByRole('dialog');
        await expect(drawer.getByText('History is kept for 30 days.')).toBeVisible();
        const execution = drawer.getByRole('row').filter({ hasText: title });
        await expect(execution).toHaveCount(1);
        await execution.getByRole('link', { name: 'Open' }).click();
        await expect(page.locator('.workspace-tab')).toHaveCount(2);
        await drawer.getByRole('button', { name: 'Close', exact: true }).first().click();
        await expect(drawer).not.toBeInViewport();
        const answer = messageRow(page, answerId).filter({ visible: true });
        await expect(answer).toBeInViewport();
        await expect(answer).toContainText(answerContent);

        const request = {
            agentID: agent.id,
            answerChatID: captainChatId,
            answerContent,
            answerMessageID: answerId,
            fireID: fireId,
            reminderID: reminderId,
            reminderTitle: title,
        };
        const nova = await novaChat<NovaReminders>(run, 'reminders', chatMarkers(), request);
        expect(nova).toMatchObject({
            agentId: agent.id,
            answerChatId: captainChatId,
            answerFocused: true,
            answerMessageId: answerId,
            dialogLabel: 'Reminders',
            escapeCloses: true,
            fireId,
            historyLabel: 'Reminder executions',
            keyboard: true,
            listLabel: 'Scheduled reminders',
            reminderId,
            reminderTitle: title,
            renderedAnswer: answerContent,
            retention: 'History is kept for 30 days.',
            tabLoop: true,
        });
        expect(nova.scheduledIds).toContain(reminderId);
        expect(nova.scheduledIds).not.toContain(canceledId);
        expect(nova.historyFireIds).toContain(fireId);
        expect(nova.scheduleSummary).toMatch(/^Daily at /u);
        expect(nova.detail).toMatch(/^Recurring reminder\n/u);
        expect(nova.detail).toContain('Instructions: Check the launch dashboard');
        expect(nova.executionDetail).toContain('Cadence: Daily');
        expect(readReminder()).toBe('scheduled:1');
        for (const file of ['nova-history.png', 'nova.png']) {
            expect(statSync(join(run.output, file)).size).toBeGreaterThan(0);
        }
        await verifyNovaCaptures(app, run.output, ['nova-history.png', 'nova.png']);
        return {
            electron: { answerId, fireId, reminderId, title },
            nova,
        };
    })
);
