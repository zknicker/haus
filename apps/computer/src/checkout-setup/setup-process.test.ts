import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { isAlive } from '../processes.fixture.ts';
import { registerSetupFixture, setupOf } from './checkout-setup.fixture.ts';

const repoWith = registerSetupFixture();

const startsOneLate = `
import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
const folder = '../../../../checkout-setups';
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
trap 'touch "../../../told-$$"; until [ "$(ls ../../.. | grep -c told-)" = 2 ]; do sleep 0.05; done; touch ended; exit 0' TERM
echo up > up
while :; do sleep 0.1; done
`;

test('a process that leaves the command late, in a group of its own, still ends with it', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'bun late.ts' } }),
        'late.ts': startsOneLate,
    });
    const target = await fixture.checkout();
    const setups = fixture.start({ refreshMs: 100, setupTimeoutMs: 5000 });

    expect(await setups.setUp(setupOf(target))).toMatch(/and it finished in \d+ s\.$/u);
    expect(isAlive(Number(await readFile(join(target.path, 'late.pid'), 'utf8')))).toBe(false);
});

test('a restart ends every setup a crash left at once, not one after another', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'exec /bin/bash stubborn.sh' } }),
        'stubborn.sh': endsOnceBothAreTold,
    });
    const targets = [await fixture.checkout('agt_alpha'), await fixture.checkout('agt_beta')];
    const before = fixture.start();
    for (const target of targets) {
        const up = join(target.path, 'up');
        expect(Bun.spawnSync(['mkfifo', up]).exitCode).toBe(0);
        await before.setUp({ ...setupOf(target), waitMs: 0 });
        expect(await readFile(up, 'utf8')).toBe('up\n');
    }
    await fixture.start({ stopGraceMs: 3000 }).recovered;

    expect(targets.map(({ path }) => existsSync(join(path, 'ended')))).toEqual([true, true]);
});
