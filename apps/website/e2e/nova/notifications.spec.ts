import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { openChannel, openSettings, restartHausServer } from '../support/server.ts';
import { chatMarkers, messageRow, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

interface NativeAlert {
    body: string;
    chatID: string;
    messageID: string;
    reason: string;
    title: string;
}

interface NativeNotifications {
    alerts: NativeAlert[];
    authorizationRequests: number;
    chatID: string;
    closedOverlayOnOpen: boolean;
    defaultOff: boolean;
    missingTaskOpenedDetails: boolean;
    observedReconnecting: boolean;
    openedChatID: string;
    optedInByMenu: boolean;
    stayedInBackground: boolean;
    unavailable: string[];
    windows: number;
}

parity('desktop.notifications', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupOwner(run);
        const markers = chatMarkers();
        const text = (name: string) => `${markers.nova} ${name}`;
        const mention = (name: string) => `[@Owner](user://${fixture.owner}) ${text(name)}`;
        const request = {
            chatID: fixture.chatId,
            mentionBefore: mention('before opting in'),
            plain: text('plain'),
            mention: mention('live'),
            probe: text('probe after restart'),
            mentionAfter: mention('after restart'),
        };
        const waitFor = (name: string) =>
            expect
                .poll(() => existsSync(join(run.output, name)), {
                    timeout: 25_000,
                    intervals: [50],
                })
                .toBe(true);

        await openChannel(page, 'all');
        const electron = { messageIds: [] as string[], generation: -1 };
        const driven = async () => {
            await waitFor('nova-notify-ready');
            const before = await fixture.send(request.mentionBefore);
            await expect(messageRow(page, before.id)).toHaveCount(1, { timeout: 15_000 });

            await openSettings(page);
            await page.getByRole('row', { exact: true, name: 'Notifications' }).click();
            const toggle = page.getByRole('switch', { name: 'Notify when needed' });
            await expect(toggle).not.toBeChecked();
            await waitFor('nova-notify-armed');
            const plain = await fixture.send(request.plain);
            const live = await fixture.send(request.mention);
            await waitFor('nova-notified');
            await page.getByRole('row', { name: 'Back to chat', exact: true }).click();
            await openChannel(page, 'all');
            await expect(messageRow(page, live.id)).toHaveCount(1, { timeout: 15_000 });
            await waitFor('nova-opened');

            electron.generation = (await restartHausServer()).generation;
            await waitFor('nova-notify-recovered');
            const probe = await fixture.send(request.probe);
            await expect(messageRow(page, probe.id)).toHaveCount(1, { timeout: 30_000 });
            const after = await fixture.send(request.mentionAfter);
            await expect(messageRow(page, after.id)).toHaveCount(1, { timeout: 15_000 });
            electron.messageIds = [before.id, plain.id, live.id, probe.id, after.id];
        };
        const [native] = await Promise.all([
            novaChat<NativeNotifications>(run, 'notifications', markers, request),
            driven(),
        ]);

        const [, , liveId, , afterId] = electron.messageIds;
        expect(native).toMatchObject({
            authorizationRequests: 1,
            chatID: fixture.chatId,
            closedOverlayOnOpen: true,
            defaultOff: true,
            missingTaskOpenedDetails: true,
            observedReconnecting: true,
            openedChatID: fixture.chatId,
            optedInByMenu: true,
            stayedInBackground: true,
            windows: 2,
        });
        expect(native.alerts).toEqual(
            [liveId, afterId].map((messageID, index) => ({
                body: `@Owner ${text(index === 0 ? 'live' : 'after restart')}`,
                chatID: fixture.chatId,
                messageID,
                reason: 'mention',
                title: expect.stringMatching(/ in #all$/u),
            }))
        );
        expect(native.unavailable.length).toBeGreaterThan(0);
        await verifyNovaCaptures(app, run.output, ['nova.png']);
        return {
            native,
            electron: { permission: 'unrequested', messageIds: electron.messageIds },
            serverGeneration: electron.generation,
            unavailable: native.unavailable,
        };
    })
);
