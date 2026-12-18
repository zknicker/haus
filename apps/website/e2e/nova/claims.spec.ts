import { randomUUID } from 'node:crypto';
import { expect, type Locator } from '@playwright/test';
import { openChannel } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    readChatMarkers,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

interface ChipState {
    label: string;
    role: string;
    status: string;
    assigneeID?: string;
}

interface ClaimsReport {
    messageID: string;
    before: ChipState;
    saved: ChipState;
    reloaded: ChipState;
    statuses: string[];
    assignees: string[];
    dialogLabel: string;
    keyboardOpened: boolean;
    escapeRestoredFocus: boolean;
    tabStayedInDialog: boolean;
    saveRestoredFocus: boolean;
}

parity('agent.claims', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const { chatId, client, serverId } = fixture;
        const content = 'Claim target ' + randomUUID();
        const { id: messageID } = await fixture.send(content);
        const promotion = await client.claim.promote.mutate({ messageId: messageID, serverId });
        const { number } = promotion.claim;
        expect(promotion.claim).toMatchObject({ assigneeAgentId: null, status: 'todo' });
        const assignees = await client.claim.assignees.query({ messageId: messageID, serverId });
        const [assignee] = assignees;
        if (!assignee) {
            throw new Error('The claims journey needs a Captain in #all.');
        }
        const read = async () => {
            const entity = await client.chat.message.query({
                chatId,
                messageId: messageID,
                serverId,
            });
            return {
                assigneeAgentId: entity?.message.claim?.assigneeAgentId,
                status: entity?.message.claim?.status,
            };
        };
        const request = {
            content,
            messageID,
            number,
            status: 'in_progress',
            assigneeID: assignee.agentId,
            assigneeName: assignee.displayName,
        };
        const markers = chatMarkers();
        const novaClaims = await novaChat<ClaimsReport>(run, 'claims', markers, request);
        const changed: ChipState = {
            label: `Claim #${number}, In progress, ${assignee.displayName}`,
            role: 'AXButton',
            status: 'in_progress',
            assigneeID: assignee.agentId,
        };
        expect(novaClaims).toEqual({
            messageID,
            before: {
                label: `Claim #${number}, Todo, Unassigned`,
                role: 'AXButton',
                status: 'todo',
            },
            saved: changed,
            reloaded: changed,
            statuses: ['Todo', 'In progress', 'In review', 'Done', 'Closed'],
            assignees: ['Unassigned', ...assignees.map(({ displayName }) => displayName)],
            dialogLabel: `Claim #${number}`,
            keyboardOpened: true,
            escapeRestoredFocus: true,
            tabStayedInDialog: true,
            saveRestoredFocus: true,
        });
        expect(await read()).toEqual({ assigneeAgentId: assignee.agentId, status: 'in_progress' });

        const owner = new RegExp(
            `(${escapeRegExp(assignee.displayName)}|@${escapeRegExp(assignee.handle)})`
        );
        await openChannel(page, 'all');
        const row = messageRow(page, messageID);
        await expectChip(row, content, number, owner);
        await page.reload();
        await openChannel(page, 'all');
        await expectChip(row, content, number, owner);
        expect(await read()).toEqual({ assigneeAgentId: assignee.agentId, status: 'in_progress' });

        const rows = readChatMarkers(fixture, [content, markers.electron, markers.nova]);
        expect(rows).toEqual([
            expect.objectContaining({ id: messageID, chatId, content, serverId }),
        ]);
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        return {
            messageID,
            number,
            assignee: { agentId: assignee.agentId, displayName: assignee.displayName },
            rows,
            novaClaims,
            electron: { chip: await row.getByTestId('message-claim-chip').innerText() },
        };
    })
);

async function expectChip(row: Locator, content: string, number: number, owner: RegExp) {
    await expect(row.getByText(content, { exact: true })).toBeInViewport({ timeout: 15_000 });
    const chip = row.getByTestId('message-claim-chip');
    await expect(chip).toBeInViewport({ timeout: 15_000 });
    await expect(chip).toContainText(`Claim #${number}`);
    await expect(chip).toContainText('In progress');
    await expect(chip).toContainText(owner);
}

function escapeRegExp(value: string) {
    return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}
