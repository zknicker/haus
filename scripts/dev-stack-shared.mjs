import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { resolveDevPorts } from './dev-ports.mjs';
import { postgresServerPath } from './postgres-server-account.mjs';

export const startupEventPrefix = 'HAUS_STARTUP_EVENT ';
const ansiPattern = /\u001B\[[0-9;?]*[ -/]*[@-~]/gu;

export function isDesktopMode(mode) {
    return mode === 'desktop';
}

export function createDevStackEnvironment({
    baseEnvironment = process.env,
    ports,
    repositoryRoot = process.cwd(),
} = {}) {
    const resolvedPorts = {
        ...resolveDevPorts({ baseEnvironment, repositoryRoot }),
        ...(ports ?? {}),
    };
    const statePaths = createDevStackStatePaths({ baseEnvironment, repositoryRoot });

    return {
        ...baseEnvironment,
        HAUS_ATTACHMENT_ROOT: baseEnvironment.HAUS_ATTACHMENT_ROOT ?? statePaths.attachmentRoot,
        HAUS_COMPUTER_DATA_ROOT:
            baseEnvironment.HAUS_COMPUTER_DATA_ROOT ?? statePaths.computerDataRoot,
        HAUS_OBJECT_STORAGE_ROOT:
            baseEnvironment.HAUS_OBJECT_STORAGE_ROOT ?? statePaths.objectStorageRoot,
        HAUS_POSTGRES_DATA_ROOT:
            baseEnvironment.HAUS_POSTGRES_DATA_ROOT ?? statePaths.postgresDataRoot,
        HAUS_POSTGRES_SOCKET_ROOT:
            baseEnvironment.HAUS_POSTGRES_SOCKET_ROOT ?? statePaths.postgresSocketRoot,
        HAUS_SERVER_PORT: baseEnvironment.HAUS_SERVER_PORT ?? resolvedPorts.hausPort,
        HAUS_SERVER_ORIGIN:
            baseEnvironment.HAUS_SERVER_ORIGIN ?? `http://127.0.0.1:${resolvedPorts.hausPort}`,
        HAUS_DEV_STACK: baseEnvironment.HAUS_DEV_STACK ?? '1',
        HAUS_WEBSITE_PORT: baseEnvironment.HAUS_WEBSITE_PORT ?? resolvedPorts.websitePort,
    };
}

export function createDevStackConfig({
    baseEnvironment = process.env,
    mode,
    ports,
    repositoryRoot,
}) {
    const isDesktop = isDesktopMode(mode);
    const devEnvironment = createDevStackEnvironment({ baseEnvironment, ports, repositoryRoot });
    return {
        appOrigin: devEnvironment.HAUS_APP_ORIGIN ?? `http://localhost:${ports.websitePort}`,
        desktopEnabled: isDesktop,
        hausServerUrl: `http://localhost:${ports.hausPort}`,
        objectStoragePath: shortenHomePath(devEnvironment.HAUS_OBJECT_STORAGE_ROOT),
        postgresDataPath: shortenHomePath(devEnvironment.HAUS_POSTGRES_DATA_ROOT),
        websiteUrl: `http://localhost:${ports.websitePort}`,
        wsUrl: `ws://localhost:${ports.hausPort}/trpc`,
    };
}

export {
    shortenHomePath,
    assertDevStackPortsAvailable,
    cleanupStaleProcesses,
    formatPortBlockers,
} from './dev-stack-ports.mjs';
import { shortenHomePath } from './dev-stack-ports.mjs';
export async function waitForPort(port, host = '127.0.0.1', timeoutMs = 30_000) {
    const deadline = Date.now() + timeoutMs;

    while (Date.now() < deadline) {
        const isOpen = await new Promise((resolve) => {
            const socket = net.connect({ host, port });
            socket.once('connect', () => {
                socket.destroy();
                resolve(true);
            });
            socket.once('error', () => {
                socket.destroy();
                resolve(false);
            });
        });

        if (isOpen) {
            return;
        }

        await sleep(100);
    }

    throw new Error(`Timed out waiting for ${host}:${port}.`);
}

export function isSuppressedStartupLine(source, line) {
    if (source === 'website') {
        return (
            /^\s*VITE v/u.test(line) ||
            /Re-optimizing dependencies because lockfile has changed/u.test(line) ||
            /➜\s+Local:/u.test(line) ||
            /➜\s+Network:/u.test(line)
        );
    }

    if (source === 'desktop') {
        return (
            /^\s*\[\d+ms\]\s+bundle/u.test(line) ||
            /^\s*\[\d+ms\]\s+compile/u.test(line) ||
            /Running BeforeDevCommand/u.test(line)
        );
    }

    return false;
}

export function stripAnsi(value) {
    return value.replace(ansiPattern, '');
}

export function createDevStackStatePaths({ baseEnvironment, repositoryRoot }) {
    const stackId =
        baseEnvironment.HAUS_DEV_STACK_ID ??
        `${path.basename(repositoryRoot)}-${hashString(repositoryRoot).slice(0, 8)}`;
    const appStateRoot = path.join(os.homedir(), '.haus', 'dev', stackId);

    return {
        appStateRoot,
        computerDataRoot: path.join(appStateRoot, 'computer'),
        attachmentRoot: path.join(appStateRoot, 'server', 'attachments'),
        objectStorageRoot: path.join(appStateRoot, 'object-storage'),
        postgresDataRoot: postgresServerPath(path.join(appStateRoot, 'postgres')),
        postgresSocketRoot: postgresServerPath(path.join(appStateRoot, 'postgres-socket')),
    };
}

function hashString(value) {
    let hash = 0;
    for (let index = 0; index < value.length; index += 1) {
        hash = Math.imul(31, hash) + value.charCodeAt(index);
    }
    return (hash >>> 0).toString(16).padStart(8, '0');
}

function sleep(durationMs) {
    return new Promise((resolve) => setTimeout(resolve, durationMs));
}
