import { createHash, randomUUID } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { formatChatReferenceTarget } from '@haus/api';
import { expect, type Page } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import { chatMarkers, messageRow, novaChat, readChatMarkers, sqlString } from './chat-journeys.ts';
import { type Run, setupPeer } from './journey.ts';

type Fixture = Awaited<ReturnType<typeof setupPeer>>;

interface RecoveryDraft {
    chatID: string;
    content: string;
    file: string;
    label: string;
    humanContent: string;
    newerDraft: string;
    reference: { label: string; query: string; target: string };
    prefix: string;
    project: string;
    query: string;
    target: string;
}

interface RecoveredSend {
    content: string;
    filename: string;
    messageID: string;
    newerDraft: string;
    nonce: string;
    skillRoundTrip: boolean;
}

export async function checkRecovery(page: Page, run: Run) {
    const peer = await setupPeer();
    const name = `recovery-${randomUUID().slice(0, 8)}`;
    const { chat, project } = await peer.client.project.create.mutate({
        name,
        serverId: peer.serverId,
    });
    expect(project.homeAgentIds).toEqual([]);
    const fixture = { ...peer, chatId: chat.id };
    fixture.sql(`insert into channel_participants(server_id, chat_id, user_id)
        values (${sqlString(fixture.serverId)}, ${sqlString(chat.id)}, ${sqlString(peer.owner)})`);
    const { options } = await fixture.client.chat.mentionOptions.query({
        chatId: chat.id,
        serverId: fixture.serverId,
    });
    const target = `user://${fixture.peerId}`;
    const human = options.find((option) => option.kind === 'user' && option.id === target);
    if (!human) {
        throw new Error('The recovery Project has no mention option for the seeded human.');
    }
    expect(options.filter((option) => option.kind === 'agent' || option.kind === 'skill')).toEqual(
        []
    );
    const projectReference = options.find(
        (option) => option.id === formatChatReferenceTarget(peer.chatId)
    );
    if (projectReference?.kind !== 'chat') {
        throw new Error('The seeded #all Project did not appear in the Server reference options.');
    }
    const reference = {
        label: projectReference.label,
        query: projectReference.insertText,
        target: projectReference.id,
    };
    const markers = chatMarkers();
    const request = (prefix: string) => {
        const file = join(run.output, `recovery-${prefix.split(' ')[0]?.toLowerCase()}.txt`);
        writeFileSync(file, `${prefix} attachment bytes\n`);
        const humanContent = `${prefix} [@${human.label}](${target})`;
        return {
            chatID: chat.id,
            content: `${humanContent} [${reference.query}](${reference.target})`,
            humanContent,
            file,
            label: human.label,
            newerDraft: `${prefix} independent newer draft`,
            prefix,
            project: name,
            query: `@${human.label.split(' ')[0]}`,
            reference,
            target,
        } satisfies RecoveryDraft;
    };
    const electronDraft = request(markers.electron);
    const novaDraft = request(markers.nova);

    await page.reload();
    await openChannel(page, name);
    const electronGate = gateFirstSend(fixture, electronDraft);
    let electron: Awaited<ReturnType<typeof confirm>>;
    try {
        await recoverInElectron(page, run.output, electronDraft, electronGate.release);
        electron = await confirm(fixture, electronDraft);
        electronGate.assertRetried();
    } finally {
        electronGate.close();
    }

    const novaGate = gateFirstSend(fixture, novaDraft);
    const pending = join(run.output, 'nova-recovery-pending');
    try {
        const released = expect
            .poll(() => existsSync(pending), { timeout: 15_000 })
            .toBe(true)
            .then(() => novaGate.release());
        const [native] = await Promise.all([
            novaChat<RecoveredSend>(run, 'composer-recovery', markers, novaDraft),
            released,
        ]);
        const nova = await confirm(fixture, novaDraft);
        novaGate.assertRetried();
        expect(native).toEqual({
            content: nova.content,
            filename: basename(novaDraft.file),
            messageID: nova.id,
            newerDraft: novaDraft.newerDraft,
            nonce: readFileSync(pending, 'utf8'),
            skillRoundTrip: true,
        });
        await expect(messageRow(page, electron.id)).toContainText(electronDraft.label);
        await expect(messageRow(page, nova.id)).toContainText(novaDraft.label);
        return { electron, nova };
    } finally {
        novaGate.close();
    }
}

async function recoverInElectron(
    page: Page,
    output: string,
    draft: RecoveryDraft,
    release: () => Promise<void>
) {
    const editor = page.getByRole('textbox', { exact: true, name: `Message ${draft.project}` });
    const chip = editor.locator('[data-slot="chip"]').filter({ hasText: draft.label });
    const project = editor.locator('[data-slot="chip"]').filter({ hasText: draft.reference.label });
    await editor.focus();
    await page.keyboard.insertText(`${draft.prefix} ${draft.query}`);
    await expect(page.getByRole('option').filter({ hasText: draft.label })).toHaveAttribute(
        'aria-selected',
        'true'
    );
    await page.screenshot({ path: join(output, 'electron-recovery-mention.png') });
    await editor.press('Tab');
    await expect(chip).toBeVisible();
    await page.keyboard.insertText(draft.reference.query);
    await expect(
        page.getByRole('option', { exact: true, name: `${draft.reference.label} Channel` })
    ).toHaveAttribute('aria-selected', 'true');
    await editor.press('Tab');
    await expect(project).toBeVisible();
    const shell = page.locator('.chat-composer-dock .prompt-input__shell').filter({ has: editor });
    const [chooser] = await Promise.all([
        page.waitForEvent('filechooser'),
        shell.getByLabel('Add attachments', { exact: true }).click(),
    ]);
    await chooser.setFiles(draft.file);
    const attachment = page.getByRole('button', {
        exact: true,
        name: 'Remove ' + basename(draft.file),
    });
    await expect(attachment).toBeVisible();
    await shell.evaluate(async (element) => {
        const motions = element
            .getAnimations({ subtree: true })
            .filter((animation) => animation.effect?.getTiming().iterations === 1);
        await Promise.allSettled(motions.map((animation) => animation.finished));
    });
    await page.screenshot({ path: join(output, 'electron-recovery-attached.png') });
    await expect(shell).toHaveCSS('height', '192.25px');
    await expect(shell.locator('.chat-attachment')).toHaveCSS('height', '60px');

    const pending = page
        .locator('[data-slot="pending-chat-message"]')
        .filter({ hasText: draft.prefix });
    const recovery = page.getByTestId('chat-composer-recovery');
    const restore = recovery.getByRole('button', { exact: true, name: 'Restore' });
    await editor.press('Enter');
    await expect(pending).toBeVisible();
    await editor.fill(draft.newerDraft);
    await expect(editor).toHaveText(draft.newerDraft);
    await release();
    await expect(recovery).toContainText(draft.prefix);
    await expect(pending).toHaveCount(0);
    await expect(editor).toHaveText(draft.newerDraft);
    await page.screenshot({ path: join(output, 'electron-recovery-failed.png') });

    await restore.click();
    await expect(chip).toBeVisible();
    await expect(project).toBeVisible();
    await expect(attachment).toBeVisible();
    await expect(recovery).toContainText(draft.newerDraft);
    await expect(editor).toBeFocused();
    await editor.press('Enter');
    await expect(chip).toHaveCount(0);
    await expect(project).toHaveCount(0);
    await expect(
        page
            .locator('[data-slot="message-scroller-item"] [data-message-id]')
            .filter({ hasText: draft.prefix })
    ).toBeVisible();
    await expect(pending).toHaveCount(0);
    await expect(recovery).toContainText(draft.newerDraft);
    await restore.click();
    await expect(editor).toHaveText(draft.newerDraft);
    await expect(attachment).toHaveCount(0);
    await expect(recovery).toHaveCount(0);
    await page.screenshot({ path: join(output, 'electron-recovery-restored.png') });
}

async function confirm(fixture: Fixture, draft: RecoveryDraft) {
    const read = () => readChatMarkers(fixture, [draft.content, draft.newerDraft]);
    await expect.poll(() => read().map(({ content }) => content)).toEqual([draft.content]);
    const [message] = read();
    if (!message) {
        throw new Error('The retried composer message was not committed.');
    }
    expect(message).toMatchObject({
        authorId: fixture.owner,
        chatId: draft.chatID,
        serverId: fixture.serverId,
    });
    const [state, filename, sha256, mentioned] = fixture
        .sql(`select a.state, a.filename, a.sha256,
        (${sqlString(fixture.peerId)} = any(m.mentioned_user_ids)) from chat_messages m
        join attachments a on a.message_id = m.id where m.id = ${sqlString(message.id)}`)
        .split('|');
    expect([state, filename, sha256, mentioned]).toEqual([
        'ready',
        basename(draft.file),
        createHash('sha256').update(readFileSync(draft.file)).digest('hex'),
        't',
    ]);
    return message;
}

function gateFirstSend(fixture: Fixture, draft: RecoveryDraft) {
    const name = `nova_recovery_${randomUUID().slice(0, 8)}`;
    fixture.sql(`
        create table ${name} (released boolean not null);
        insert into ${name} values (false);
        create sequence ${name}_attempt;
        create function ${name}_decline() returns trigger language plpgsql as $fixture$
        declare deadline timestamptz := clock_timestamp() + interval '10 seconds';
        begin
            if nextval('${name}_attempt') = 1 then
                while not (select released from ${name}) and clock_timestamp() < deadline loop
                    perform pg_sleep(0.05);
                end loop;
                raise exception 'Composer recovery fixture declined the first send';
            end if;
            return new;
        end;
        $fixture$;
        create trigger ${name} before insert on chat_messages for each row
        when (new.chat_id = ${sqlString(draft.chatID)} and new.content = ${sqlString(draft.content)}
            and new.author_user_id = ${sqlString(fixture.owner)}) execute function ${name}_decline();
    `);
    return {
        release: async () => {
            await expect.poll(() => fixture.sql(`select is_called from ${name}_attempt`)).toBe('t');
            fixture.sql(`update ${name} set released = true`);
        },
        assertRetried: () => {
            expect(fixture.sql(`select last_value from ${name}_attempt`)).toBe('2');
        },
        close: () => {
            fixture.sql(`update ${name} set released = true`);
            fixture.sql(`drop trigger ${name} on chat_messages;
                drop function ${name}_decline();
                drop sequence ${name}_attempt;
                drop table ${name};`);
        },
    };
}
