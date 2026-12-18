import { randomUUID } from 'node:crypto';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { expect } from '@playwright/test';
import { z } from 'zod';
import { AgentDelivery } from '../../../server/src/agent-delivery/delivery.ts';
import { connectHausDatabase } from '../../../server/src/postgres/connection.ts';
import { FakeTransport } from '../../../server/test/agent-inbox-harness.ts';
import { settledSummary } from '../../../server/test/chat-engagement-harness.ts';
import { RecordingRunner } from '../../../server/test/recording-runner.ts';
import { installRealtimeProxy } from '../support/realtime-proxy.ts';
import { openChannel, seedHumanIdentity } from '../support/server.ts';
import {
    chatMarkers,
    messageRow,
    novaChat,
    readChatMarkers,
    verifyNovaCaptures,
} from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

parity('chat.engagements', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        await seedHumanIdentity(fixture.client, fixture.serverId);
        const peer = await fixture.client.member.get.query({
            serverId: fixture.serverId,
            userId: fixture.peerId,
        });
        expect(peer.handle, 'The fixture sender requires an active Server handle').toBeTruthy();
        const agents = await fixture.client.agent.list.query({ serverId: fixture.serverId });
        const seeded = agents.find((candidate) => candidate.handle === 'blippy');
        if (!seeded) {
            throw new Error('The isolated Server did not seed Blippy.');
        }
        const agent = seeded;
        const label = `${agent.displayName} is typing`;
        const interim = `I’m checking the release ${randomUUID()}.`;
        const reply = `Finished the check ${randomUUID()}.`;
        const chat = { chatId: fixture.chatId, serverId: fixture.serverId };
        const markers = chatMarkers();
        const request = { agentID: agent.id, interim, label, reply };

        const proxy = await installRealtimeProxy(page);
        await page.reload();
        await openChannel(page, 'all');
        await expect
            .poll(
                () => proxy.subscriptions.filter(({ path }) => path === 'chat.onEngagement').length
            )
            .toBeGreaterThan(0);
        const browserStream = proxy.latest('chat.onEngagement');
        const strip = page.locator('[data-slot="chat-typing"]').filter({ visible: true });
        const avatars = strip.locator('[data-typist-avatar]');
        const launches = strip.locator('[data-slot="chat-typing-launch"]');
        const composer = page.getByRole('textbox', { exact: true, name: 'Message all' });
        await expect(avatars).toHaveCount(0);
        const resting = await composer.boundingBox();
        expect(resting).not.toBeNull();
        expect((await strip.boundingBox())?.height).toBe(30);

        const connection = await connectHausDatabase(fixture.databaseUrl);
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(connection.db, transport, undefined, runner);
        let runID: string | undefined;
        try {
            const native = novaChat<typeof request & { heldBeforeReply: boolean }>(
                run,
                'engagements',
                markers,
                request
            );
            const [result, messageID] = await Promise.all([native, exercise()]);
            expect(result).toMatchObject(request);
            await verifyNovaCaptures(app, run.output, [
                'nova-engagement-live.png',
                'nova-engagement-settled.png',
            ]);
            return { ...result, messageID, reservedHeight: 30 };
        } finally {
            try {
                if (runID) {
                    await delivery.onTurnSettled(agent.computerId, settledSummary(agent.id, runID));
                }
            } finally {
                await connection.close();
            }
        }

        async function exercise() {
            await signal('ready');
            const human = await fixture.send('Please check the release status.');
            transport.online.add(agent.computerId);
            runner.attach(agent.id);
            await delivery.deliver({
                ...chat,
                addressedReason: null,
                agentId: agent.id,
                content: human.content,
                dedupeKey: human.id,
                sequence: human.sequence,
                source: 'human',
            });
            const started = runner.startFrames().at(-1);
            if (!started) {
                throw new Error(
                    'The isolated Server did not dispatch a run to the fixture runner.'
                );
            }
            runID = started.start.runId;
            await delivery.onAck({ agentId: agent.id, runId: runID });
            expect((await fixture.client.chat.engagements.query(chat)).engagements).toEqual([]);
            await post('/api/agent/events/visible', started.runCredential, {
                composed: true,
                messages: [{ chatId: fixture.chatId, id: human.id, sequence: human.sequence }],
            });
            await expect(strip.getByText(label, { exact: true })).toBeAttached();
            await expect(avatars).toHaveCount(1);
            await expect(avatars).toHaveAttribute('data-typist-avatar', agent.id);
            await showFace('🤔');
            expect(await composer.boundingBox()).toEqual(resting);
            expect(proxy.deliveredTo(browserStream)).toContainEqual(
                expect.objectContaining({
                    agentId: agent.id,
                    chatId: fixture.chatId,
                    runId: runID,
                    type: 'chat.engagement.started',
                })
            );
            await page.screenshot({ path: join(run.output, 'electron-engagement-live.png') });

            await page.reload();
            await openChannel(page, 'all');
            await expect(strip.getByText(label, { exact: true })).toBeAttached();
            await signal('recovered');
            const acknowledgement = await send(started.runCredential, interim, false);
            await expect(messageRow(page, acknowledgement.id)).toContainText(interim);
            await expect(avatars).toHaveCount(1);
            await signal('interim');
            await expect
                .poll(() => Date.now() - Date.parse(acknowledgement.created_at))
                .toBeGreaterThan(2_000);
            const [done] = await Promise.all([
                send(started.runCredential, reply, true),
                (async () => {
                    await showFace('😊');
                    await page.screenshot({
                        path: join(run.output, 'electron-engagement-settled.png'),
                    });
                })(),
            ]);
            expect(done.content).toBe(reply);
            expect(readChatMarkers(fixture, [reply])).toEqual([
                expect.objectContaining({ id: done.id, ...chat }),
            ]);
            await expect(messageRow(page, done.id)).toContainText(reply);
            await expect(avatars).toHaveCount(0);
            expect((await fixture.client.chat.engagements.query(chat)).engagements).toEqual([]);
            expect(await composer.boundingBox()).toEqual(resting);
            return done.id;
        }

        async function showFace(face: string) {
            const glyph = launches.filter({ hasText: face }).locator('span').last();
            await expect
                .poll(
                    () =>
                        glyph.evaluateAll(([element]) =>
                            element ? Number(getComputedStyle(element).opacity) : 0
                        ),
                    {
                        intervals: [20, 40, 80],
                    }
                )
                .toBeGreaterThan(0.5);
        }

        async function signal(status: 'ready' | 'recovered' | 'interim') {
            await expect
                .poll(() => existsSync(join(run.output, `nova-engagement-${status}`)), {
                    timeout: 15_000,
                })
                .toBe(true);
        }

        async function send(credential: string, content: string, done: boolean) {
            const { message } = z
                .object({
                    state: z.literal('sent'),
                    message: z.object({
                        id: z.string().min(1),
                        content: z.string(),
                        created_at: z.iso.datetime(),
                    }),
                })
                .parse(
                    await post('/api/agent/messages/send', credential, {
                        content,
                        done,
                        nonce: randomUUID(),
                        target: '#all',
                    })
                );
            return message;
        }

        async function post(path: string, credential: string, body: object) {
            const response = await fetch(`http://127.0.0.1:${run.port}${path}`, {
                body: JSON.stringify(body),
                headers: {
                    Authorization: `Bearer ${credential}`,
                    'Content-Type': 'application/json',
                },
                method: 'POST',
            });
            expect(response.ok, `${path} returned ${response.status}`).toBe(true);
            const payload: unknown = await response.json();
            return payload;
        }
    })
);
