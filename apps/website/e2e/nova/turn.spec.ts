import { existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import type { ExecutionJournalUploadRecord } from '@haus/api';
import { expect } from '@playwright/test';
import { AgentDelivery } from '../../../server/src/agent-delivery/delivery.ts';
import { connectHausDatabase } from '../../../server/src/postgres/connection.ts';
import { FakeTransport } from '../../../server/test/agent-inbox-harness.ts';
import { settledSummary } from '../../../server/test/chat-engagement-harness.ts';
import { RecordingRunner } from '../../../server/test/recording-runner.ts';
import { sendBootstrap, socketMessage, socketOpen } from '../support/computer-socket.ts';
import { assertOpaqueId, seedHumanIdentity } from '../support/server.ts';
import { chatMarkers, novaChat, verifyNovaCaptures } from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

const inspected = 'call_2';
const evidence = 'Evidence 2';
const reasoning = 'Inspecting the active queue.';
const appended = 'Additional reasoning arrives above the inspected tool.';
const latest = 'The latest reasoning is now visible.';
const offline = 'Stored while the App was offline.';
const tools = 40;

type Upload = (records: ExecutionJournalUploadRecord[]) => Promise<void>;

interface TurnReport {
    agentID: string;
    anchorDrift: number;
    chatRefreshes: number;
    expanded: string[];
    focusRestored: boolean;
    humanScroll: number;
    reconnectDrift: number;
    recovered: boolean;
    retainedRow: boolean;
    runID: string;
    tools: number;
}

parity('agent.turn', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        await seedHumanIdentity(fixture.client, fixture.serverId);
        const agents = await fixture.client.agent.list.query({ serverId: fixture.serverId });
        const agent = agents.find((candidate) => candidate.handle === 'blippy');
        if (!agent) {
            throw new Error('The isolated Server did not seed Blippy.');
        }
        assertOpaqueId(agent.computerId);
        const computer = new WebSocket(`ws://127.0.0.1:${run.port}/computer/attachment`);
        await socketOpen(computer);
        const accepted = socketMessage(computer);
        sendBootstrap(
            computer,
            `dev-computer:${fixture.serverId}:${agent.computerId}:local-only`,
            'complete'
        );
        await accepted;
        const connection = await connectHausDatabase(fixture.databaseUrl);
        const transport = new FakeTransport();
        const runner = new RecordingRunner();
        const delivery = new AgentDelivery(connection.db, transport, undefined, runner);
        let runId: string | undefined;
        try {
            const human = await fixture.send('Please inspect the active queue.');
            transport.online.add(agent.computerId);
            runner.attach(agent.id);
            await delivery.deliver({
                chatId: fixture.chatId,
                serverId: fixture.serverId,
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
            const runID = started.start.runId;
            runId = runID;
            await delivery.onAck({ agentId: agent.id, runId: runID });
            await post('/api/agent/events/visible', started.runCredential, {
                composed: true,
                messages: [{ chatId: fixture.chatId, id: human.id, sequence: human.sequence }],
            });
            await expect
                .poll(async () =>
                    (
                        await fixture.client.chat.engagements.query({
                            chatId: fixture.chatId,
                            serverId: fixture.serverId,
                        })
                    ).engagements.map((engagement) => engagement.runId)
                )
                .toEqual([runID]);

            const now = Date.now();
            const startedAt = new Date(now - 83_000).toISOString();
            let sequence = 0;
            const upload: Upload = async (records) => {
                const throughSequence = sequence + records.length;
                const acked = new Promise<void>((resolve, reject) => {
                    const onAck = (event: { data: unknown }) => {
                        const frame = JSON.parse(String(event.data));
                        if (
                            frame.type === 'agent-execution-journal-ack' &&
                            frame.throughSequence === throughSequence
                        ) {
                            computer.removeEventListener('message', onAck);
                            if (frame.status === 'stored') {
                                resolve();
                            } else {
                                reject(new Error(`Journal upload was ${frame.status}`));
                            }
                        }
                    };
                    computer.addEventListener('message', onAck);
                });
                computer.send(
                    JSON.stringify({
                        agentId: agent.id,
                        records: records.map((record) => ({ record, sequence: ++sequence })),
                        runId: runID,
                        runStartedAt: startedAt,
                        type: 'agent-execution-journal-records',
                    })
                );
                await acked;
            };
            await upload([
                {
                    document: { runId: runID, startedAt, status: 'running', tools: [] },
                    type: 'open',
                },
                { block: { id: 'thought', startedAt, text: reasoning }, type: 'reasoning' },
                ...Array.from(
                    { length: tools },
                    (_, index) =>
                        ({
                            tool: {
                                toolCallId: `call_${index}`,
                                toolName: 'bash',
                                startedAt: new Date(now - 70_000 + index * 1000).toISOString(),
                                endedAt: new Date(now - 69_500 + index * 1000).toISOString(),
                                status: 'completed',
                                input: { command: `cd /tmp\necho inspection-${index}` },
                                output: `Evidence ${index}`,
                            },
                            type: 'tool',
                        }) satisfies ExecutionJournalUploadRecord
                ),
            ]);

            const request = {
                agentID: agent.id,
                agentName: agent.displayName,
                appended,
                evidence,
                inspected,
                late: 'call_late',
                latest,
                offline,
                reasoning,
                runID,
                tools,
            };
            const native = novaChat<TurnReport>(run, 'turn', chatMarkers(), request);
            const [result] = await Promise.all([native, stage(upload, now)]);
            expect(result).toMatchObject({
                agentID: agent.id,
                chatRefreshes: 0,
                expanded: [`tool:${inspected}`],
                focusRestored: true,
                recovered: true,
                retainedRow: true,
                runID,
                tools: tools + 1,
            });
            expect(result.anchorDrift).toBeLessThan(2);
            expect(result.reconnectDrift).toBeLessThan(2);
            expect(result.humanScroll).toBeGreaterThan(80);
            await verifyNovaCaptures(app, run.output, ['nova.png']);

            const slug = fixture.sql('select slug from servers limit 1');
            await page.evaluate((path) => {
                location.hash = path;
            }, `/s/${slug}/agents/${agent.id}/activity`);
            const header = page.locator(
                `[data-log-turn="${runID}"] [data-log-header][aria-expanded]`
            );
            await expect(header).toBeVisible();
            if ((await header.getAttribute('aria-expanded')) !== 'true') {
                await header.click();
            }
            await expect(header).toHaveAttribute('aria-expanded', 'true');
            const tool = page.locator(`[data-trace-anchor="tool:${inspected}"]`);
            const trigger = tool.getByRole('button').first();
            await trigger.click();
            await expect(trigger).toHaveAttribute('aria-expanded', 'true');
            await expect(tool).toContainText(evidence);
            await expect(page.locator('[data-trace-anchor="tool:call_late"]')).toBeAttached();
            await expect(page.getByText(offline, { exact: true })).toBeAttached();
            await tool.scrollIntoViewIfNeeded();
            return { ...result, electronExpanded: true };
        } finally {
            try {
                if (runId) {
                    await delivery.onTurnSettled(agent.computerId, settledSummary(agent.id, runId));
                }
            } finally {
                computer.close();
                await connection.close();
            }
        }

        async function stage(upload: Upload, now: number) {
            await signal('turn-expanded');
            await upload([
                {
                    input: { command: 'cd /tmp\necho late-arriving-evidence' },
                    occurredAt: new Date(now - 70_500).toISOString(),
                    toolCallId: 'call_late',
                    toolName: 'bash',
                    type: 'tool-call',
                },
                {
                    isError: false,
                    occurredAt: new Date(now - 70_400).toISOString(),
                    output: 'Late evidence',
                    preliminary: false,
                    toolCallId: 'call_late',
                    toolName: 'bash',
                    type: 'tool-result',
                },
                {
                    id: 'thought',
                    text: '\n\n' + `${appended}\n\n`.repeat(12),
                    type: 'reasoning-append',
                },
            ]);
            await signal('turn-scrolled');
            await upload([
                { id: 'latest', startedAt: new Date().toISOString(), type: 'reasoning-start' },
                { id: 'latest', text: latest, type: 'reasoning-append' },
            ]);
            await signal('turn-offline');
            await upload([
                { id: 'latest', endedAt: new Date().toISOString(), type: 'reasoning-end' },
                { id: 'offline', startedAt: new Date().toISOString(), type: 'reasoning-start' },
                { id: 'offline', text: offline, type: 'reasoning-append' },
            ]);
            writeFileSync(join(run.output, 'turn-online'), '');
        }

        async function signal(name: string) {
            await expect
                .poll(() => existsSync(join(run.output, name)), { timeout: 15_000 })
                .toBe(true);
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
        }
    })
);
