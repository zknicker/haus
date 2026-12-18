import { randomUUID } from 'node:crypto';
import { appSessionSchema } from '@haus/api/app-session';
import { expect } from '@playwright/test';
import { assertOpaqueId, openChannel } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    sqlString,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity, type Run } from './journey.ts';
import { setupOwner } from './owner.ts';

type Fixture = Awaited<ReturnType<typeof setupOwner>>;

interface Frame {
    label: string;
    origin: string;
    policy: string;
    text: string;
}

interface PagesReport {
    address: string;
    besideChat: boolean;
    cardHelp: string;
    cardKeyView: boolean;
    cardLabel: string;
    cardRole: string;
    closedToComposer: boolean;
    fenceTextHidden: boolean;
    keyboardOpened: boolean;
    messageID: string;
    pointerReused: boolean;
    prose: string;
    tab: string;
    viewer: Frame;
    viewerFocused: boolean;
    visual: Frame;
    visualHeight: number;
}

const visualTitle = 'Launch readiness';

parity('rich.pages', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const markers = chatMarkers();
        const agents = await fixture.client.agent.list.query({ serverId: fixture.serverId });
        const blippy = agents.find((agent) => agent.handle === 'blippy');
        if (!blippy) {
            throw new Error('The isolated Server must seed Blippy.');
        }
        const slug = randomUUID().replaceAll('-', '').slice(0, 12);
        const fileName = `pages-${slug}.html`;
        const path = `agents/${blippy.handle}/workbench/${fileName}`;
        const pageTitle = `Launch audit ${slug}`;
        const pageText = `Isolated page fixture ${slug}`;
        const visualText = `Ready 3 of 4 ${slug}`;
        const prose = `${markers.nova} Here is the launch readiness.`;
        await publishPage(run, fixture.serverId, path, pageDocument(pageTitle, pageText));
        const content = [
            prose,
            '```visual ' + visualTitle,
            `<h2>${visualTitle}</h2><p>${visualText}</p>`,
            '<svg role="img" aria-label="Readiness" viewBox="0 0 200 20" width="200" height="20"><rect width="150" height="20" fill="var(--chart-1)"/></svg>',
            '```',
            '',
            '```page',
            JSON.stringify({ path: `drive/${path}`, title: pageTitle }),
            '```',
        ].join('\n');
        const messageID = seedAgentMessage(fixture, blippy.id, `msg_nova_pages_${slug}`, content);

        const native = await novaChat<PagesReport>(run, 'pages', markers, {
            messageID,
            prose,
            visualTitle,
            visualText,
            pageTitle,
            pageDetail: `Page · ${fileName}`,
            fileName,
            pageHeading: pageTitle,
            pageText,
        });
        expect(native).toMatchObject({
            messageID,
            prose,
            fenceTextHidden: true,
            cardLabel: `Open ${pageTitle}`,
            cardHelp: `Page · ${fileName}`,
            cardRole: 'AXButton',
            cardKeyView: true,
            tab: fileName,
            address: `Drive/${path}`,
            keyboardOpened: true,
            viewerFocused: true,
            besideChat: true,
            pointerReused: true,
            closedToComposer: true,
        });
        expect(native.visual.label).toBe(visualTitle);
        expect(native.visual.text).toContain(visualText);
        expect(native.visualHeight).toBeGreaterThanOrEqual(120);
        expect(native.viewer.text).toContain(pageTitle);
        expect(native.viewer.text).toContain(pageText);
        for (const frame of [native.visual, native.viewer]) {
            expect(frame.policy).toContain("default-src 'none'");
            expect(frame.origin).not.toMatch(/^https?:/u);
        }

        await page.reload();
        await openChannel(page, 'all');
        const row = messageRow(page, messageID);
        await expect(row.getByText(prose)).toBeVisible();
        await expect(row.getByText('```', { exact: false })).toHaveCount(0);
        const visual = row.frameLocator(`iframe[title="${visualTitle}"]`);
        await expect(visual.getByText(visualText)).toBeVisible();
        const card = row.getByRole('button', { name: `Open ${pageTitle}` });
        await expect(card).toBeVisible();
        await card.focus();
        await card.press('Enter');
        const viewer = page.frameLocator(`iframe[title$="${fileName}"]`);
        await expect(viewer.getByRole('heading', { name: pageTitle })).toBeVisible();
        await expect(viewer.getByText(pageText)).toBeVisible();
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        return { chatId: fixture.chatId, messageID, path, native };
    })
);

function pageDocument(title: string, text: string) {
    return `<!doctype html><!-- <head> --><html><head><meta charset="utf-8"><title>${title}</title></head><body><main><h1>${title}</h1><p>${text}</p></main></body></html>`;
}

async function publishPage(run: Run, serverId: string, path: string, html: string) {
    assertOpaqueId(serverId);
    const origin = `http://127.0.0.1:${run.port}`;
    const sessionResponse = await fetch(`${origin}/auth/dev/session`);
    expect(sessionResponse.ok).toBe(true);
    const session = appSessionSchema.parse(await sessionResponse.json());
    const query = new URLSearchParams({
        content_type: 'text/html',
        path,
        request_id: `nova_pages_${randomUUID().replaceAll('-', '')}`,
    });
    const response = await fetch(`${origin}/artifacts/${serverId}/publish?${query}`, {
        body: html,
        headers: {
            authorization: `Bearer ${session.accessToken}`,
            'content-type': 'application/octet-stream',
        },
        method: 'PUT',
    });
    expect(response.status, await response.clone().text()).toBe(200);
}

function seedAgentMessage(fixture: Fixture, agentId: string, id: string, content: string) {
    assertOpaqueId(agentId);
    assertOpaqueId(id);
    fixture.sql(`begin;
        insert into chat_messages (id, server_id, chat_id, sequence, author_agent_id, content, nonce)
        select '${id}', server_id, id, last_message_sequence + 1, '${agentId}', ${sqlString(content)}, '${id}'
        from chats where id = '${fixture.chatId}';
        update chats set last_message_sequence = last_message_sequence + 1 where id = '${fixture.chatId}';
        commit;`);
    const stored = fixture.sql(`select content from chat_messages where id = '${id}'`);
    expect(stored).toBe(content);
    return id;
}
