import { randomUUID } from 'node:crypto';
import { agentTurnSummarySchema } from '@haus/api';
import { expect, type Page } from '@playwright/test';
import { connectHausDatabase } from '../../../server/src/postgres/connection.ts';
import { recordAgentTurnSummary } from '../../../server/src/server-agents/record-agent-turn.ts';
import { assertOpaqueId } from '../support/server.ts';
import { chatMarkers, novaChat, sqlString, verifyNovaCaptures } from './chat-journeys.ts';
import { parity, setupPeer } from './journey.ts';

interface TurnRef {
    runID: string;
    summary: string;
}

interface ActivityReport {
    captainID: string;
    filterLabel: string;
    filterValue: string;
    filterRole: string;
    unfiltered: TurnRef[];
    filtered: TurnRef[];
    reloaded: TurnRef[];
    visibleEntries: string[];
    entryLabel: string;
    opened: string;
    dialogLabel: string;
    detail: { name: string; value: string }[];
    focusRestored: boolean;
    reads: number;
}

parity('agent.activity', (run) =>
    run.electron(async (page, app) => {
        const fixture = await setupPeer();
        const agents = await fixture.client.agent.list.query({ serverId: fixture.serverId });
        const captain = agents.find((agent) => agent.handle === 'blippy');
        const other = agents.find((agent) => agent.handle === 'tiny');
        if (!(captain && other)) {
            throw new Error('The isolated Server did not seed Blippy and Tiny.');
        }
        assertOpaqueId(captain.id);
        assertOpaqueId(other.id);

        const now = Date.now();
        const seeds = [
            { agent: captain, minutes: 9, summary: `Checked the release notes ${randomUUID()}` },
            { agent: other, minutes: 6, summary: `Tidied the backlog ${randomUUID()}` },
            { agent: captain, minutes: 3, summary: `Shipped the hotfix ${randomUUID()}` },
        ].map((seed) => ({
            ...seed,
            runID: `run_nova_${randomUUID().replaceAll('-', '')}`,
            startedAt: new Date(now - seed.minutes * 60_000),
        }));
        const connection = await connectHausDatabase(fixture.databaseUrl);
        try {
            for (const seed of seeds) {
                await recordAgentTurnSummary(
                    connection.db,
                    seed.agent.computerId,
                    agentTurnSummarySchema.parse({
                        activity: {
                            operations: [
                                {
                                    category: 'running_command',
                                    completed: 2,
                                    failed: 0,
                                    interrupted: 0,
                                },
                            ],
                        },
                        agentId: seed.agent.id,
                        endedAt: new Date(seed.startedAt.getTime() + 42_000).toISOString(),
                        messageCount: 1,
                        modelId: seed.agent.desiredModelId,
                        outputProduced: true,
                        runId: seed.runID,
                        runtimeId: seed.agent.desiredRuntimeId,
                        startedAt: seed.startedAt.toISOString(),
                        status: 'completed',
                        summary: seed.summary,
                        tokenUsage: null,
                        type: 'turn',
                    })
                );
            }
        } finally {
            await connection.close();
        }
        const stored = fixture.sql(
            `select count(*) from agent_turns where run_id in (${seeds.map((seed) => sqlString(seed.runID)).join(',')})`
        );
        expect(Number(stored)).toBe(seeds.length);

        const newest = [...seeds].reverse();
        const turns = newest
            .filter((seed) => seed.agent.id === captain.id)
            .map(({ runID, summary }) => ({ runID, summary }));
        const others = newest
            .filter((seed) => seed.agent.id === other.id)
            .map(({ runID, summary }) => ({ runID, summary }));
        const request = {
            captainID: captain.id,
            captainName: captain.displayName,
            others,
            turns,
        };

        const result = await novaChat<ActivityReport>(run, 'activity', chatMarkers(), request);
        expect(result.unfiltered.map((turn) => turn.runID)).toEqual(
            newest.map((seed) => seed.runID)
        );
        expect(result.filtered).toEqual(turns);
        expect(result.reloaded).toEqual(turns);
        expect(result.visibleEntries.slice(0, turns.length)).toEqual(
            turns.map((turn) => turn.summary)
        );
        expect(result).toMatchObject({
            captainID: captain.id,
            dialogLabel: turns[0]?.summary,
            filterLabel: 'Filter by Captain',
            filterRole: 'AXPopUpButton',
            filterValue: captain.displayName,
            focusRestored: true,
            opened: turns[0]?.runID,
        });
        expect(result.entryLabel).toContain(turns[0]?.summary);
        expect(result.detail).toEqual(
            expect.arrayContaining([
                { name: 'Captain', value: captain.displayName },
                { name: 'Status', value: 'Completed' },
                { name: 'Messages', value: '1 sent' },
                { name: 'Work', value: '2 commands' },
            ])
        );
        expect(result.reads).toBeGreaterThanOrEqual(3);

        await page.keyboard.press('Alt+Meta+Digit5');
        const log = page.locator('[data-activity-log]');
        const seeded = newest.map((seed) => seed.runID);
        await logged(page, seeded).toEqual(seeded);
        await page
            .getByRole('button', { exact: true, name: 'Filter by Captain: All Captains' })
            .click();
        await page
            .getByRole('menu', { name: 'Captains' })
            .getByRole('menuitemcheckbox')
            .filter({ hasText: captain.displayName })
            .click();
        await page.keyboard.press('Escape');
        await expect(
            page.getByRole('button', {
                exact: true,
                name: `Filter by Captain: ${captain.displayName}`,
            })
        ).toBeVisible();
        expect(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('agents')).toBe(
            captain.id
        );
        await logged(page, seeded).toEqual(turns.map((turn) => turn.runID));

        await page.reload();
        await expect(log).toBeVisible();
        expect(new URLSearchParams(new URL(page.url()).hash.split('?')[1]).get('agents')).toBe(
            captain.id
        );
        await logged(page, seeded).toEqual(turns.map((turn) => turn.runID));
        for (const turn of turns) {
            await expect(page.locator(`[data-log-turn="${turn.runID}"]`)).toContainText(
                'Ran 2 commands · sent 1 message'
            );
        }
        const header = page.locator(`[data-log-turn="${turns[0]?.runID}"] [data-log-header]`);
        if ((await header.getAttribute('aria-expanded')) !== 'true') {
            await header.click();
        }
        await expect(header).toHaveAttribute('aria-expanded', 'true');

        await verifyNovaCaptures(app, run.output, ['nova.png', 'nova-filtered.png']);
        return { ...result, electronTurns: turns.map((turn) => turn.runID) };
    })
);

function logged(page: Page, seeded: string[]) {
    return expect.poll(() =>
        page
            .locator('[data-log-turn]')
            .evaluateAll(
                (rows, ids) =>
                    rows
                        .map((row) => row.getAttribute('data-log-turn'))
                        .filter((id) => id !== null && ids.includes(id)),
                seeded
            )
    );
}
