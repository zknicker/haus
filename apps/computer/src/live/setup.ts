import { execFile } from 'node:child_process';
import { accessSync, constants, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { LiveScreenSetup } from '@haus/api';
import { runtimeSearchPath } from '../runtime-discovery.ts';

const version = '0.2.0';
const run = promisify(execFile);
export function relayEnginePath() {
    const home = process.env.XDG_DATA_HOME || join(homedir(), '.local', 'share');
    return join(home, 'screen-relay', 'engine', version, 'relay-engine');
}

function installed() {
    try {
        accessSync(relayEnginePath(), constants.X_OK);
        return statSync(relayEnginePath()).isFile();
    } catch {
        return false;
    }
}

async function install() {
    const path = runtimeSearchPath();
    const node = Bun.which('node', { PATH: path });
    const npx = Bun.which('npx', { PATH: path });
    const env = {
        HOME: homedir(),
        PATH: path,
        XDG_DATA_HOME: process.env.XDG_DATA_HOME,
        TMPDIR: process.env.TMPDIR,
        HOMEBREW_NO_AUTO_UPDATE: '1',
        npm_config_ignore_scripts: 'true',
    };
    const options = { cwd: '/', env, timeout: 10_000 };
    if (!node || !npx) {
        return 'needs-node';
    }
    const { stdout } = await run(node, ['--version'], options);
    if (!(Number.parseInt(stdout.slice(1), 10) >= 22)) {
        return 'needs-node';
    }
    if (!Bun.which('brew', { PATH: path })) {
        return 'needs-homebrew';
    }
    if (!(await run('/usr/bin/xcode-select', ['-p'], options).catch(() => null))) {
        return 'needs-tools';
    }
    await run(npx, ['--yes', 'screen-relay@' + version, 'install', '--yes'], {
        ...options,
        timeout: 600_000,
        maxBuffer: 8 * 1024 * 1024,
    });
    await run(relayEnginePath(), ['--help'], options);
    return 'installed';
}

export function createLiveSetup(hasEngine: () => boolean, build: () => Promise<LiveScreenSetup>) {
    let state: LiveScreenSetup = 'available';
    const status: () => LiveScreenSetup = () => {
        if (state === 'installing' || state === 'failed') {
            return state;
        }
        if (hasEngine()) {
            return 'installed';
        }
        return state === 'installed' ? 'available' : state;
    };
    return {
        status,
        async request(action: 'check' | 'install', report: () => Promise<void>) {
            if (action === 'check' || status() === 'installed' || state === 'installing') {
                await report();
                return;
            }
            state = 'installing';
            try {
                await report();
                state = await build();
                if (state === 'installed' && !hasEngine()) {
                    state = 'failed';
                }
            } catch {
                state = 'failed';
            }
            await report();
        },
    };
}
export const liveSetup = createLiveSetup(installed, install);
