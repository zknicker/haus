import { afterEach, expect, test } from 'bun:test';
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';

const workflowPath = fileURLToPath(
    new URL('../../../.github/workflows/deploy-haus-server.yml', import.meta.url)
);
const proof =
    'docker exec -u haus-runner haus-runner /app/apps/runner/container/prove-network-deny.sh';
const recreate =
    'bunx varlock@1.16.1 run -- docker compose -f apps/server/compose.yml -p haus --profile runner up -d --no-build --force-recreate --wait haus-runner';
const folders: string[] = [];

afterEach(() => {
    for (const folder of folders.splice(0)) {
        rmSync(folder, { force: true, recursive: true });
    }
});

test('a drained runner that was never replaced starts again without asking 1Password', () => {
    const { calls, exitCode } = rollBack({ current: 'old', drained: 'old', resolves: false });

    expect(calls).toEqual(['docker stop -t 60 haus-runner', 'docker start haus-runner', proof]);
    expect(exitCode).toBe(0);
});

test('a new runner that failed stops, and the previous image replaces it', () => {
    const { calls, exitCode } = rollBack({ current: 'new', drained: 'old' });

    expect(calls).toEqual(['docker stop -t 10 haus-runner', `${recreate} [old-sha]`, proof]);
    expect(exitCode).toBe(0);
});

test('a first runner that failed stays stopped, with nothing to bring back', () => {
    const { calls, exitCode } = rollBack({ current: 'new', drained: '', previousImage: '' });

    expect(calls).toEqual(['docker stop -t 10 haus-runner']);
    expect(exitCode).toBe(0);
});

test('the network proof waits for the entrypoint, and a runner that never passes it stops', () => {
    const slow = rollBack({ current: 'old', drained: 'old', proofFailures: 2 });
    expect(slow.calls.filter((call) => call === proof)).toHaveLength(3);
    expect(slow.calls.at(-1)).toBe(proof);
    expect(slow.exitCode).toBe(0);

    const open = rollBack({ current: 'old', drained: 'old', proofFailures: 99 });
    expect(open.calls.at(-1)).toBe('docker stop -t 10 haus-runner');
    expect(open.exitCode).toBe(1);
});

function rollBack(host: {
    current: string;
    drained: string;
    previousImage?: string;
    proofFailures?: number;
    resolves?: boolean;
}) {
    const folder = mkdtempSync(join(tmpdir(), 'haus-runner-rollback-'));
    folders.push(folder);
    const log = join(folder, 'calls');
    writeFileSync(log, '');
    program(
        folder,
        'docker',
        `if [ "$1" = inspect ]; then echo "$CURRENT"; exit 0; fi
echo "docker $*" >>"$CALLS"
if [ "$1" = exec ] && [ "$(grep -c '^docker exec' "$CALLS")" -le "$PROOF_FAILURES" ]; then exit 1; fi`
    );
    program(
        folder,
        'bunx',
        `echo "bunx $* [$HAUS_RUNNER_IMAGE_TAG]" >>"$CALLS"
exit "$RESOLVE_EXIT"`
    );
    program(folder, 'sleep', 'exit 0');
    const { exitCode } = Bun.spawnSync(['/bin/bash', '-c', rollbackScript()], {
        env: {
            CALLS: log,
            CURRENT: host.current,
            HAUS_RUNNER_DRAINED_CONTAINER: host.drained,
            HAUS_RUNNER_PREVIOUS_IMAGE: host.previousImage ?? 'haus-runner:old-sha',
            PATH: `${folder}:/usr/bin:/bin`,
            PROOF_FAILURES: String(host.proofFailures ?? 0),
            RESOLVE_EXIT: host.resolves === false ? '1' : '0',
        },
    });
    return { calls: readFileSync(log, 'utf8').trim().split('\n'), exitCode };
}

function program(folder: string, name: string, script: string) {
    const path = join(folder, name);
    writeFileSync(path, `#!/bin/sh\n${script}\n`);
    chmodSync(path, 0o755);
}

function rollbackScript() {
    const workflow = parse(readFileSync(workflowPath, 'utf8')) as {
        jobs: { deploy: { steps: { name?: string; run?: string }[] } };
    };
    const step = workflow.jobs.deploy.steps.find(
        ({ name }) => name === 'Roll the Agent runner back'
    );
    return step?.run ?? 'exit 64';
}
