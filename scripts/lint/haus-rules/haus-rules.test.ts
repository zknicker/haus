import { expect, test } from 'bun:test';
import { readdirSync } from 'node:fs';
import { join } from 'node:path';
import plugin from './plugin.mjs';

const nodeTestTimeoutMs = 60_000;
const caseFiles = readdirSync(import.meta.dir)
    .filter((name) => name.endsWith('.cases.mjs'))
    .sort();

test('every registered haus rule has a cases file and every cases file a rule', () => {
    expect(caseFiles).toEqual(
        Object.keys(plugin.rules)
            .map((rule) => `${rule}.cases.mjs`)
            .sort()
    );
});

/**
 * Oxlint's RuleTester refuses to run under Bun, so the valid and invalid
 * cases for each repo rule (`*.cases.mjs`) run through `node --test`.
 */
test(
    'every haus Oxlint rule passes its valid and invalid cases',
    () => {
        const run = Bun.spawnSync(
            ['node', '--test', ...caseFiles.map((name) => join(import.meta.dir, name))],
            { stderr: 'pipe', stdout: 'pipe' }
        );
        const output = `${run.stdout.toString()}${run.stderr.toString()}`;
        expect(output).toContain(`ℹ fail 0`);
        expect(run.exitCode, output).toBe(0);
    },
    nodeTestTimeoutMs
);
