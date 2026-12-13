import { lstat } from 'node:fs/promises';
import { basename } from 'node:path';

const privilegedActivationHelper = '/usr/local/libexec/haus/activate-haus-server';
const serverLabel = 'system/com.haus.server';
const serverPlist = '/Library/LaunchDaemons/com.haus.server.plist';
const serverHealthUrl = 'http://127.0.0.1:18791/healthz';
const fileTypeMask = 0o17_0000;
const directoryType = 0o04_0000;
const regularFileType = 0o10_0000;

interface ActivationPathStat {
    mode: number;
    uid: number;
}

interface LaunchctlResult {
    exitCode: number;
    stdout: string;
}

type RunLaunchctl = (args: string[]) => LaunchctlResult;

export async function restartProductionServer() {
    const previousPid = readProductionServerPid();
    run('/bin/launchctl', ['kickstart', '-k', serverLabel]);
    return previousPid;
}

export async function startProductionServer(
    launchctl: RunLaunchctl = runLaunchctl,
    inspect: (path: string) => Promise<ActivationPathStat> = lstat
) {
    const service = launchctl(['print', serverLabel]);
    if (service.exitCode === 0) {
        assertLaunchctlSuccess(launchctl(['kickstart', '-k', serverLabel]));
        return {
            introducedLabel: false,
            previousPid: parseServerPid(service.stdout),
        };
    }
    if (service.exitCode !== 113) {
        throw new Error(`launchctl failed with exit code ${service.exitCode}.`);
    }

    await assertProductionServerPlist(inspect);
    assertLaunchctlSuccess(launchctl(['bootstrap', 'system', serverPlist]));
    return { introducedLabel: true, previousPid: null };
}

export function stopProductionServer(launchctl: RunLaunchctl = runLaunchctl) {
    assertLaunchctlSuccess(launchctl(['bootout', serverLabel]));
}

export async function waitForRestartedServerHealth(
    previousPid: string | null,
    probe = {
        readServerPid: readProductionServerPid,
        serverHealthy: fetchProductionServerHealth,
        sleep: () => Bun.sleep(1000),
    }
) {
    for (let attempt = 0; attempt < 30; attempt += 1) {
        const currentPid = probe.readServerPid();
        if (currentPid && currentPid !== previousPid && (await probe.serverHealthy())) {
            return true;
        }
        await probe.sleep();
    }
    return false;
}

export async function assertPrivilegedActivationHelper(
    actualPath: string,
    inspect: (path: string) => Promise<ActivationPathStat> = lstat
) {
    if (actualPath !== privilegedActivationHelper) {
        throw new Error('Haus activation must run from the exact root-owned path.');
    }

    await assertRootOwnedComponents(
        [
            ['/usr/local', directoryType],
            ['/usr/local/libexec', directoryType],
            ['/usr/local/libexec/haus', directoryType],
            [privilegedActivationHelper, regularFileType],
        ],
        inspect
    );
}

function readProductionServerPid() {
    const result = runLaunchctl(['print', serverLabel]);
    assertLaunchctlSuccess(result);
    return parseServerPid(result.stdout);
}

async function assertProductionServerPlist(inspect: (path: string) => Promise<ActivationPathStat>) {
    await assertRootOwnedComponents(
        [
            ['/Library', directoryType],
            ['/Library/LaunchDaemons', directoryType],
            [serverPlist, regularFileType],
        ],
        inspect
    );
}

async function assertRootOwnedComponents(
    components: readonly (readonly [path: string, expectedType: number])[],
    inspect: (path: string) => Promise<ActivationPathStat>
) {
    for (const [path, expectedType] of components) {
        const stat = await inspect(path);
        if (
            stat.uid !== 0 ||
            (stat.mode & 0o022) !== 0 ||
            (stat.mode & fileTypeMask) !== expectedType
        ) {
            throw new Error(`${path} must be root-owned and not writable by the deploy runner.`);
        }
    }
}

function runLaunchctl(args: string[]) {
    const result = Bun.spawnSync(['/bin/launchctl', ...args], {
        stderr: 'pipe',
        stdout: 'pipe',
    });
    return {
        exitCode: result.exitCode,
        stdout: result.stdout.toString(),
    };
}

function assertLaunchctlSuccess(result: LaunchctlResult) {
    if (result.exitCode !== 0) {
        throw new Error(`launchctl failed with exit code ${result.exitCode}.`);
    }
}

function parseServerPid(output: string) {
    return output.match(/^\s*pid = (\d+)$/mu)?.[1] ?? null;
}

async function fetchProductionServerHealth() {
    try {
        const response = await fetch(serverHealthUrl, {
            signal: AbortSignal.timeout(1000),
        });
        if (!response.ok) {
            return false;
        }
        return (await response.json()).status === 'ok';
    } catch {
        return false;
    }
}

function run(command: string, args: string[], cwd?: string) {
    const result = Bun.spawnSync([command, ...args], {
        cwd,
        stderr: 'pipe',
        stdout: 'pipe',
    });
    if (result.exitCode !== 0) {
        throw new Error(`${basename(command)} failed with exit code ${result.exitCode}.`);
    }
}
