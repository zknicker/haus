import { createHash, randomBytes } from 'node:crypto';
import { statSync } from 'node:fs';
import { join } from 'node:path';
import { agentSkillImportCommandSchema } from '@haus/api';
import { expect, type Page } from '@playwright/test';
import { bootstrapAnswer, sendBootstrap, socketOpen } from '../support/computer-socket.ts';
import { assertOpaqueId, attachComputer, captainRow, openChannel } from '../support/server.ts';
import { chatMarkers, novaChat, sqlString, verifyNovaCaptures } from './chat-journeys.ts';
import { parity } from './journey.ts';
import { setupOwner } from './owner.ts';

interface NovaSkills {
    agentId: string;
    otherAgentId: string;
    sourceId: string;
    skillName: string;
    notice: string;
    before: string[];
    after: string[];
    other: string[];
    offered: string[];
    keyboard: boolean;
    accessible: boolean;
    focusReturned: boolean;
}

interface Skill {
    description: string;
    hash: string;
    modifiedAt: string;
    name: string;
}

parity('agent.skills', (run) =>
    run.electron(async (page, app) => {
        const { client, serverId, sql } = await setupOwner(run);
        const slug = sql(`select slug from servers where id=${sqlString(serverId)}`);
        const captains = sql(`select id from agents where server_id=${sqlString(serverId)}
            and display_name in ('Blippy','Tiny') order by display_name`).split('\n');
        expect(captains).toHaveLength(2);
        const [selected, other] = captains;
        assertOpaqueId(selected);
        assertOpaqueId(other);
        const homes = sql(
            `select id||'|'||coalesce(computer_id,'') from agents where id in ('${selected}','${other}')`
        );
        const credential = `skills-${randomBytes(24).toString('hex')}`;
        const { computerId } = await attachComputer(client, { credential, slug });
        assertOpaqueId(computerId);
        const computer = new WebSocket(`ws://127.0.0.1:${run.port}/computer/attachment`);
        await socketOpen(computer);
        const accepted = bootstrapAnswer(computer);
        sendBootstrap(computer, credential, 'complete');
        expect(await accepted).toMatchObject({ mode: 'ordinary' });
        const fixture = fakeComputer(computer, [selected, other]);
        try {
            sql(
                `update agents set computer_id='${computerId}' where id in ('${selected}','${other}')`
            );
            fixture.report();
            await expect
                .poll(() =>
                    sql(
                        `select jsonb_array_length(reported_inventory->'importableSkills') from computers where id='${computerId}'`
                    )
                )
                .toBe('2');
            const [electronSkill, novaSkill] = fixture.sources;

            await page.reload();
            await openChannel(page, 'all');
            await openSkills(page, 'Tiny');
            await expect(page.getByText('No skills yet.', { exact: true })).toBeVisible();
            await page.reload();
            await openChannel(page, 'all');
            await openSkills(page, 'Blippy');
            await page.getByRole('button', { name: 'Add Skills', exact: true }).click();
            await page
                .getByRole('button', { name: 'Add Electron Field Notes', exact: true })
                .click();
            await expect(page.getByText('Electron Field Notes', { exact: true })).toBeVisible();
            expect(fixture.names(selected)).toEqual([electronSkill.name]);
            expect(fixture.names(other)).toEqual([]);

            fixture.fail(selected, novaSkill.id);
            await expect
                .poll(() =>
                    sql(
                        `select reported_inventory->'agentSkillImports'->0->>'status' from computers where id='${computerId}'`
                    )
                )
                .toBe('failed');
            const nova = await novaChat<NovaSkills>(run, 'skills', chatMarkers(), {
                agentId: selected,
                computerId,
                otherAgentId: other,
                skillName: novaSkill.name,
                sourceId: novaSkill.id,
            });
            expect(nova).toEqual({
                accessible: true,
                after: [electronSkill.name, novaSkill.name],
                agentId: selected,
                before: [electronSkill.name],
                focusReturned: true,
                keyboard: true,
                notice: 'Added Nova Field Notes to Blippy.',
                offered: ['Nova Field Notes'],
                other: [],
                otherAgentId: other,
                skillName: novaSkill.name,
                sourceId: novaSkill.id,
            });
            expect(fixture.requests).toEqual([
                { agentId: selected, sourceId: electronSkill.id },
                { agentId: selected, sourceId: novaSkill.id },
            ]);
            expect(fixture.retries).toHaveLength(1);
            const listed = await client.computer.list.query({ serverId });
            const inventory = listed.find((entry) => entry.id === computerId)?.reportedInventory;
            const owned = (agentId: string) =>
                inventory?.agentSkills
                    ?.find((entry) => entry.agentId === agentId)
                    ?.skills.map((skill) => skill.name);
            expect(owned(selected)).toEqual([electronSkill.name, novaSkill.name]);
            expect(owned(other)).toEqual([]);
            await expect(page.getByText('Nova Field Notes', { exact: true })).toBeVisible();
            expect(statSync(join(run.output, 'nova.png')).size).toBeGreaterThan(0);
            await verifyNovaCaptures(app, run.output, ['nova.png']);
            return { electron: fixture.names(selected), nova, other: fixture.names(other) };
        } finally {
            computer.close();
            for (const line of homes.split('\n')) {
                const [id, home] = line.split('|');
                assertOpaqueId(id);
                sql(
                    `update agents set computer_id=${home ? sqlString(home) : 'null'} where id=${sqlString(id)}`
                );
            }
        }
    })
);

async function openSkills(page: Page, name: string) {
    await captainRow(page, name).click();
    const panel = page.getByRole('complementary', { name: 'Captain panel' });
    await panel
        .getByRole('grid', { name: 'Setup' })
        .getByRole('row', { name: 'All settings', exact: true })
        .click();
    await panel
        .getByRole('grid', { name: 'All settings' })
        .getByRole('row', { name: /^Skills/u })
        .click();
    await expect(page.getByRole('button', { name: 'Add Skills', exact: true })).toBeVisible();
}

function fakeComputer(socket: WebSocket, captains: string[]) {
    const source = (name: string) => ({
        description: `${name} fixture reported by an isolated fake Computer.`,
        id: `hsk_${randomBytes(10).toString('hex')}`,
        name,
        source: 'Nova parity fixture',
    });
    const sources = [source('electron-field-notes'), source('nova-field-notes')] as const;
    const libraries = new Map<string, Skill[]>(captains.map((id) => [id, []]));
    const imports: object[] = [];
    const requests: { agentId: string; sourceId: string }[] = [];
    const stale = new Set<string>();
    const retries: string[] = [];
    const report = () =>
        socket.send(
            JSON.stringify({
                inventory: {
                    agentSkillImports: imports,
                    agentSkills: [...libraries].map(([agentId, skills]) => ({ agentId, skills })),
                    importableSkills: sources,
                    name: 'Skills Fixture',
                    runtimes: [
                        {
                            id: 'codex',
                            label: 'Codex',
                            models: [{ id: 'gpt-5.6-sol', label: 'GPT-5.6 Sol' }],
                        },
                    ],
                },
                type: 'report',
            })
        );
    socket.addEventListener('message', (event) => {
        const command = agentSkillImportCommandSchema.safeParse(JSON.parse(String(event.data)));
        if (!command.success) {
            return;
        }
        const { agentId, requestId, sourceId } = command.data;
        requests.push({ agentId, sourceId });
        const host = sources.find((candidate) => candidate.id === sourceId);
        const library = libraries.get(agentId);
        const updatedAt = new Date().toISOString();
        if (!(host && library)) {
            socket.send(
                JSON.stringify({
                    agentId,
                    error: 'The fixture does not know that Captain or skill.',
                    requestId,
                    sourceId,
                    status: 'failed',
                    type: 'agent-skill-import-result',
                    updatedAt,
                })
            );
            return;
        }
        const apply = () => {
            const appliedAt = new Date().toISOString();
            const skill = {
                description: host.description,
                hash: createHash('sha256').update(`${agentId}:${host.name}`).digest('hex'),
                modifiedAt: appliedAt,
                name: host.name,
            };
            library.push(skill);
            imports.unshift({
                agentId,
                requestId,
                skill,
                sourceId,
                status: 'applied',
                updatedAt: appliedAt,
            });
            socket.send(
                JSON.stringify({
                    agentId,
                    requestId,
                    skill,
                    sourceId,
                    status: 'applied',
                    type: 'agent-skill-import-result',
                    updatedAt: appliedAt,
                })
            );
            report();
        };
        if (!stale.has(`${agentId}:${sourceId}`)) {
            apply();
            return;
        }
        stale.delete(`${agentId}:${sourceId}`);
        retries.push(requestId);
        socket.send(
            JSON.stringify({
                agentId,
                requestId,
                sourceId,
                status: 'accepted',
                type: 'agent-skill-import-result',
                updatedAt,
            })
        );
        setTimeout(apply, 2500);
    });
    return {
        fail: (agentId: string, sourceId: string) => {
            stale.add(`${agentId}:${sourceId}`);
            imports.unshift({
                agentId,
                error: 'A stale fixture failure from an earlier request.',
                requestId: `req_${randomBytes(10).toString('hex')}`,
                sourceId,
                status: 'failed',
                updatedAt: new Date().toISOString(),
            });
            report();
        },
        names: (agentId: string) => (libraries.get(agentId) ?? []).map((skill) => skill.name),
        report,
        requests,
        retries,
        sources,
    };
}
