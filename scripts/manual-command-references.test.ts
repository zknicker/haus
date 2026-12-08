import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { commandGroups } from '../packages/agent-cli/src/agent-cli.ts';
import type { SubCommand } from '../packages/agent-cli/src/subcommand.ts';
import { manualTopics, resolveManualTopic } from '../packages/agent-manual/src/index.ts';
import {
    renderAgentInstructions,
    renderTaskInstructions,
} from '../packages/agent-prompt/src/index.ts';

const scopes: Record<string, SubCommand[]>[] = [commandGroups];

test('Manual and prompt guidance reference registered Haus subcommands and flags', () => {
    const texts = [
        ...manualTopics.map((topic) => topic.body),
        renderAgentInstructions({
            agentId: 'test',
            agentName: 'Test',
            homeTimezone: 'UTC',
            initialRole: null,
            machine: 'test',
            runtimeVersion: 'test',
            workspacePath: '/workspace',
        }),
        renderTaskInstructions({
            agentId: 'test',
            machine: 'test',
            runtimeVersion: 'test',
            task: {
                captainHandle: 'orbit',
                driveFolders: ['agents/orbit/reports/k3mq7xta'],
                issues: [{ code: 'GEN-12', description: 'Fix it.', title: 'Fix login' }],
                repo: { name: 'acme/app', ref: null },
                shortId: 'k3mq7xta',
                title: 'Fix login',
            },
            workspacePath: '/workspace',
        }),
    ];
    const referenced = new Set<string>();
    const unknown: string[] = [];
    const recovery = [
        '../apps/server/src/agent-api/reminder-routes.ts',
        '../apps/server/src/server-agents/creation-guidance.ts',
    ].flatMap((path) =>
        [
            ...readFileSync(new URL(path, import.meta.url), 'utf8').matchAll(
                /'([^'\n]*haus [^'\n]+)'/gu
            ),
        ].map((match) => match[1]!)
    );
    for (const text of [
        ...recovery,
        ...texts.flatMap((body) =>
            [...body.matchAll(/`([^`]+)`/gu)].map((match) => match[1]!.replace(/\s+/gu, ' '))
        ),
    ]) {
        for (const [, group, verb, tail] of text.matchAll(
            /\bhaus ([a-z-]+) ([a-z-]+)([^\n`]*)/gu
        )) {
            const bare = verb!.startsWith('-');
            const command = scopes
                .flatMap((scope) => scope[group!] ?? [])
                .find((entry) => (bare ? entry.bare : !entry.bare && entry.name === verb));
            referenced.add(bare ? `haus ${group}` : `haus ${group} ${verb}`);
            if (!command) {
                unknown.push(`haus ${group} ${verb}`);
                continue;
            }
            const flags = new Set(['--help', ...command.flags.map((flag) => flag.name)]);
            const flagText = bare ? `${verb}${tail}` : tail!;
            for (const [flag] of flagText.split(/\bhaus /u)[0]!.matchAll(/--[a-z][a-z-]*/gu)) {
                if (!flags.has(flag)) {
                    unknown.push(`haus ${group} ${verb} ${flag}`);
                }
            }
        }
    }
    expect(unknown).toEqual([]);
    expect([...referenced]).toEqual(
        expect.arrayContaining(['haus message send', 'haus task start', 'haus claim'])
    );
});

test('literal recipe references in all Manual guidance resolve', () => {
    for (const body of manualTopics.map((topic) => topic.body)) {
        for (const [topic] of body.matchAll(/recipes\/[a-z-]+\/[a-z][a-z-]+/gu)) {
            expect(resolveManualTopic(topic), topic).not.toBeNull();
        }
    }
});
