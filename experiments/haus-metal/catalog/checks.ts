import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { z } from 'zod';

export function readChecks(output: string) {
    const build = dirname(output);
    const latest = join(build, 'verified-run');
    if (!existsSync(latest)) {
        return;
    }
    const directory = readFileSync(latest, 'utf8').trim();
    if (!/^verify\.[a-zA-Z0-9]+$/u.test(directory)) {
        throw new Error('Invalid Gallery verification directory');
    }
    const run = join(build, directory);
    const stamp = join(run, 'gallery.sha256');
    const log = join(run, 'actions.log');
    const receipt = join(run, 'checks.json');
    if (![stamp, log, receipt].every(existsSync)) {
        return;
    }
    const current = execFileSync(join(dirname(build), 'gallery/fingerprint.sh'));
    if (!readFileSync(stamp).equals(current)) {
        return;
    }
    const passed = z.array(z.string()).parse(JSON.parse(readFileSync(receipt, 'utf8')));
    return { passed, evidence: relative(output, log) };
}

export function behaviorCheck(run: ReturnType<typeof readChecks>, group?: string) {
    if (!group) {
        return;
    }
    if (run && !run.passed.includes(group)) {
        throw new Error(`Gallery verification did not run ${group}`);
    }
    return { group, verified: !!run, evidence: run?.evidence };
}
