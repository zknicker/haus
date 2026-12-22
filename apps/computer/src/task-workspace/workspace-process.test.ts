import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isAlive, registerWorkspaceFixture, repository } from './task-workspace.fixture.ts';

const workspaceWith = registerWorkspaceFixture();

const startsOneLate = `
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
const folder = '../../../../workspace-runs';
const records = () =>
    existsSync(folder)
        ? readdirSync(folder)
              .filter((file) => file.endsWith('.json'))
              .map((file) => readFileSync(folder + '/' + file, 'utf8'))
              .join('')
        : '';
while (records() === '') await Bun.sleep(20);
const child = spawn('/bin/sleep', ['30'], { detached: true, stdio: 'ignore' });
child.unref();
await Bun.write('late.pid', String(child.pid));
while (!records().includes('"pid":' + child.pid + ',')) await Bun.sleep(20);
`;

const endsOnceBothAreTold = `
trap 'touch "told-$1"; until [ -e "told-$2" ]; do sleep 0.05; done; touch "ended-$1"; exit 0' TERM
echo up > "up-$1"
while :; do sleep 0.1; done
`;

test('a process that leaves the command late, in a group of its own, still ends with it', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'bun late.ts' } }),
        'late.ts': startsOneLate,
    });
    const { path } = await fixture.checkout();
    const mac = fixture.start({ refreshMs: 100, setupTimeoutMs: 5000 });
    await mac.answer({ agentId: 'agt_alpha', kind: 'setup', repository });
    const { checkouts } = await mac.until(
        ({ checkouts: [checkout] }) =>
            checkout?.setup.state === 'done' || checkout?.setup.state === 'failed'
    );

    expect(checkouts[0]?.setup.state).toBe('done');
    expect(isAlive(Number(await readFile(join(path, 'late.pid'), 'utf8')))).toBe(false);
});

test('a restart ends every run a crash left at once, not one after another', async () => {
    const fixture = await workspaceWith({
        '.codex/environments/environment.toml': [
            '[[actions]]\nname = "one"\ncommand = "exec /bin/bash stubborn.sh one two"',
            '[[actions]]\nname = "two"\ncommand = "exec /bin/bash stubborn.sh two one"',
        ].join('\n'),
        'stubborn.sh': endsOnceBothAreTold,
    });
    const { path } = await fixture.checkout();
    const before = fixture.start();
    for (const name of ['one', 'two']) {
        const up = join(path, `up-${name}`);
        expect(Bun.spawnSync(['mkfifo', up]).exitCode).toBe(0);
        await before.run(`codex-environment:${name}`);
        expect(await readFile(up, 'utf8')).toBe('up\n');
    }

    const after = fixture.start({ stopGraceMs: 3000 });
    const { runs } = await after.read();

    expect(runs.map(({ name, state }) => `${name} ${state}`).sort()).toEqual([
        'one exited',
        'two exited',
    ]);
    expect(['ended-one', 'ended-two'].filter((file) => existsSync(join(path, file)))).toEqual([
        'ended-one',
        'ended-two',
    ]);
});
