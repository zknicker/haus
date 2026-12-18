import { randomUUID } from 'node:crypto';
import { expect } from '@playwright/test';
import { createAppTestFixture } from '../support/app-session.ts';
import { createChannelAgent } from '../support/channel-agent.ts';
import { assertOpaqueId, openChannel, runPsql } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    sqlString,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity } from './journey.ts';

interface DecisionObservation {
    decisionID: string;
    replyID: string;
    parentID: string;
    entryLabel: string;
    dialogLabel: string;
    optionLabels: string[];
    openBefore: number;
    openAfter: number;
    visibleReplies: number;
    keyboardOpened: boolean;
    keyLoopContained: boolean;
    escapeRestoredFocus: boolean;
    focusAfterAnswer: boolean;
    focusedEntryLabel: string;
    quoted: boolean;
    quoteTitle: string;
    quoteLabel: string;
}

interface ReplyRow {
    answerOptionIndex: number | null;
    authorId: string | null;
    content: string;
    decisionId: string;
    id: string;
    parentId: string;
    status: string;
}

parity('agent.decisions', (run) =>
    run.electron(async (page, app) => {
        const { accessToken, databaseUrl, userId } = await createAppTestFixture();
        const sql = (query: string) => runPsql(databaseUrl, query);
        const [serverId, slug] = sql('select id,slug from servers limit 1').split('|');
        assertOpaqueId(serverId);
        assertOpaqueId(userId);
        sql(`insert into server_memberships(id,server_id,user_id,role)
            values('mem_decisions','${serverId}','${userId}','admin');
            update server_memberships set handle='decider' where user_id in
            (select id from users where auth_subject='dev:haus:owner') and server_id='${serverId}'`);
        const owner = sql(`select id from users where auth_subject='dev:haus:owner'`);
        assertOpaqueId(owner);
        const agent = await createChannelAgent({
            channelName: 'all',
            databaseUrl,
            serverId,
            slug,
            token: accessToken,
        });
        const ask = async (question: string, options: string[]) => {
            await agent.ask({
                addresseeHandle: 'decider',
                evidence: 'The release notes are drafted and the beta list is ready.',
                nonce: randomUUID(),
                options,
                question,
                recommendedIndex: 0,
            });
            const [decisionID, messageID] = sql(
                `select id,message_id from decisions where question=${sqlString(question)}`
            ).split('|');
            assertOpaqueId(decisionID);
            assertOpaqueId(messageID);
            return { decisionID, messageID, options, question };
        };
        const tag = () => randomUUID().slice(0, 8);
        const novaTag = tag();
        const nova = await ask(`When should the beta ship? ${novaTag}`, [
            `Ship Friday ${novaTag}`,
            `Hold until Monday ${novaTag}`,
        ]);
        const electronTag = tag();
        const electron = await ask(`Who should get the invite? ${electronTag}`, [
            `Everyone on the list ${electronTag}`,
            `Only the first 25 ${electronTag}`,
        ]);

        const observed = await novaChat<DecisionObservation>(run, 'decisions', chatMarkers(), {
            decisionID: nova.decisionID,
            messageID: nova.messageID,
            question: nova.question,
            options: nova.options,
            option: nova.options[1],
            optionIndex: 1,
            recommendedIndex: 0,
        });
        expect(observed).toMatchObject({
            decisionID: nova.decisionID,
            parentID: nova.messageID,
            dialogLabel: nova.question,
            optionLabels: [`${nova.options[0]} (recommended)`, nova.options[1]],
            openBefore: 2,
            openAfter: 1,
            visibleReplies: 1,
            keyboardOpened: true,
            keyLoopContained: true,
            escapeRestoredFocus: true,
            focusAfterAnswer: true,
            quoted: true,
            quoteTitle: `Decision · ${nova.question}`,
        });
        expect(observed.entryLabel).toContain(nova.question);
        expect(observed.focusedEntryLabel).toContain(electron.question);
        expect(observed.quoteLabel).toContain(`Decision · ${nova.question}`);
        for (const raw of ['**', 'user://', '[@decider]']) {
            expect(observed.quoteTitle).not.toContain(raw);
            expect(observed.quoteLabel).not.toContain(raw);
        }

        await page.reload();
        await expect(page.getByRole('navigation', { name: 'Tabs', exact: true })).toBeVisible();
        await page.keyboard.press('Alt+Meta+Digit1');
        const cards = page.locator('.decision-card');
        await expect(cards).toHaveCount(1, { timeout: 15_000 });
        const card = cards.filter({ hasText: electron.question });
        await expect(card).toBeInViewport();
        await card.getByRole('button', { exact: true, name: electron.options[0] }).click();
        await expect(page.getByText('Nothing needs you', { exact: true })).toBeInViewport({
            timeout: 15_000,
        });

        const read = () =>
            JSON.parse(
                sql(`select coalesce(json_agg(json_build_object(
                    'id', m.id, 'content', m.content, 'authorId', m.author_user_id,
                    'parentId', m.reply_to_message_id, 'decisionId', d.id, 'status', d.status,
                    'answerOptionIndex', d.answer_option_index
                ) order by m.sequence), '[]')
                from decisions d join chat_messages m on m.reply_to_message_id = d.message_id
                where d.id in (${[nova.decisionID, electron.decisionID].map(sqlString).join(',')})`)
            ) as ReplyRow[];
        await expect.poll(() => read().length).toBe(2);
        const rows = read();
        expect(rows).toEqual([
            {
                answerOptionIndex: 1,
                authorId: owner,
                content: nova.options[1],
                decisionId: nova.decisionID,
                id: observed.replyID,
                parentId: nova.messageID,
                status: 'answered',
            },
            expect.objectContaining({
                answerOptionIndex: 0,
                authorId: owner,
                content: electron.options[0],
                decisionId: electron.decisionID,
                parentId: electron.messageID,
                status: 'answered',
            }),
        ]);

        await openChannel(page, 'all');
        const electronReply = rows[1]?.id ?? '';
        await expect(messageRow(page, electronReply)).toContainText(electron.options[0]);
        await expect(messageRow(page, observed.replyID)).toContainText(nova.options[1]);
        await expect(
            page.locator('[data-side="end"] .transcript-bubble').getByText(nova.options[1], {
                exact: true,
            })
        ).toHaveCount(1);
        for (const decision of [nova, electron]) {
            await expect(
                page.locator('[data-inline-reply-preview]', {
                    hasText: `Decision · ${decision.question}`,
                })
            ).toHaveCount(1);
        }
        await messageRow(page, electronReply).scrollIntoViewIfNeeded();
        await verifyNovaCaptures(app, run.output, ['nova-inbox.png', 'nova.png']);
        return { chatId: agent.chatId, decisions: [nova, electron], rows, novaObserved: observed };
    })
);
