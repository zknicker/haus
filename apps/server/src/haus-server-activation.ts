#!/usr/bin/env bun

import { lstat, readlink, realpath, rename, rm, symlink } from 'node:fs/promises';
import { basename, isAbsolute, join, resolve } from 'node:path';
import {
    assertPrivilegedActivationHelper,
    restartProductionServer,
    startProductionServer,
    stopProductionServer,
    waitForRestartedServerHealth,
} from './haus-server-launchd.ts';

export {
    assertPrivilegedActivationHelper,
    startProductionServer,
    stopProductionServer,
    waitForRestartedServerHealth,
} from './haus-server-launchd.ts';

const productionRoot = '/Users/zknicker/srv/haus';
const revisionPattern = /^[0-9a-f]{40}$/u;

interface ActivateHausReleaseInput {
    deployRoot: string;
    restartServer(): Promise<string | null> | string | null;
    serverHealthy(previousPid: string | null): Promise<boolean>;
    sourceRevision: string;
    startServer(): Promise<ProductionServerActivation> | ProductionServerActivation;
    stopServer(): Promise<void> | void;
}

interface ProductionServerActivation {
    introducedLabel: boolean;
    previousPid: string | null;
}

export async function activateHausRelease(input: ActivateHausReleaseInput) {
    assertActivationRevision(input.sourceRevision);
    const deployRoot = resolve(input.deployRoot);
    const releaseRoot = join(deployRoot, 'releases', input.sourceRevision);
    await assertContainedRelease(deployRoot, releaseRoot, input.sourceRevision);
    const currentPath = join(deployRoot, 'current');
    const previousRelease = await readCurrentRelease(deployRoot, currentPath);

    await switchCurrentRelease(deployRoot, currentPath, releaseRoot);
    let introducedLabel = false;
    try {
        const activation = await input.startServer();
        introducedLabel = activation.introducedLabel;
        const { previousPid } = activation;
        if (!(await input.serverHealthy(previousPid))) {
            throw new Error('Activated Haus Server did not become healthy.');
        }
    } catch (error) {
        if (previousRelease) {
            await switchCurrentRelease(deployRoot, currentPath, previousRelease);
            await input.restartServer();
        } else {
            if (!introducedLabel) {
                throw new Error(
                    'Haus Server activation failed without proving the Server label stopped; current remains on the failed release.',
                    { cause: error }
                );
            }
            try {
                await input.stopServer();
            } catch (stopError) {
                throw new Error(
                    'Haus Server rollback could not stop the introduced Server label; current remains on the failed release.',
                    {
                        cause: new AggregateError(
                            [error, stopError],
                            'Activation and Server label stop both failed.'
                        ),
                    }
                );
            }
            await rm(currentPath, { force: true });
        }
        throw new Error('Haus Server activation failed and rolled back.', { cause: error });
    }

    return input.sourceRevision;
}

async function readCurrentRelease(deployRoot: string, currentPath: string) {
    let target: string;
    try {
        target = await readlink(currentPath);
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
    if (!isAbsolute(target)) {
        throw new Error('Current Haus release must use an absolute release path.');
    }
    const sourceRevision = basename(target);
    assertActivationRevision(sourceRevision);
    await assertContainedRelease(deployRoot, target, sourceRevision);
    return target;
}

async function switchCurrentRelease(deployRoot: string, currentPath: string, releaseRoot: string) {
    const nextPath = join(deployRoot, `.current.${process.pid}`);
    await rm(nextPath, { force: true });
    await symlink(releaseRoot, nextPath);
    await rename(nextPath, currentPath);
}

async function assertContainedRelease(
    deployRoot: string,
    releaseRoot: string,
    sourceRevision: string
) {
    const expectedReleaseRoot = join(deployRoot, 'releases', sourceRevision);
    if (releaseRoot !== expectedReleaseRoot) {
        throw new Error('Haus release resolves outside the production release root.');
    }
    const releaseStat = await lstat(releaseRoot);
    if (!releaseStat.isDirectory() || releaseStat.isSymbolicLink()) {
        throw new Error('Haus activation target must be a real release directory.');
    }
    const canonicalDeployRoot = await realpath(deployRoot);
    const canonicalReleaseRoot = await realpath(releaseRoot);
    if (canonicalReleaseRoot !== join(canonicalDeployRoot, 'releases', sourceRevision)) {
        throw new Error('Haus release resolves outside the production release root.');
    }
}

function assertActivationRevision(value: string) {
    if (!revisionPattern.test(value)) {
        throw new Error('Haus activation requires a full lowercase Git SHA.');
    }
}

async function main() {
    await assertPrivilegedActivationHelper(process.execPath);
    const [sourceRevision, ...extra] = process.argv.slice(2);
    if (!(sourceRevision && extra.length === 0)) {
        throw new Error('Usage: activate-haus-server FULL_GIT_SHA');
    }

    const activatedRevision = await activateHausRelease({
        deployRoot: productionRoot,
        restartServer: restartProductionServer,
        serverHealthy: waitForRestartedServerHealth,
        sourceRevision,
        startServer: startProductionServer,
        stopServer: stopProductionServer,
    });
    console.log(`Activated Haus Server release ${activatedRevision}.`);
}

if (import.meta.main) {
    await main();
}
