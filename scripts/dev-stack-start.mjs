import path from 'node:path';
import {
    prepareDevObjectStorage,
    reserveDevObjectStoragePort,
    shouldRunDevObjectStorage,
    stopStaleDevObjectStorage,
    waitForDevObjectStorage,
} from './dev-object-storage.mjs';
import {
    postgresLocaleEnvironment,
    prepareDevPostgres,
    reserveDevPostgresPort,
    stopStaleDevPostgres,
    waitForDevPostgres,
} from './dev-postgres.mjs';
import { prepareServerDatabase } from './dev-stack-database.mjs';
import {
    createRunnerServerEnvironment,
    createRunnerToken,
} from './dev-stack-runner-environment.mjs';
import { createRunnerSpawnOptions, resolveRunnerDataRoot } from './dev-stack-runner.mjs';
import {
    createDesktopDevEnvironment,
    createDevServerEnvironment,
    prepareHostedMcps,
} from './dev-stack-server-environment.mjs';
import {
    assertDevStackPortsAvailable,
    cleanupStaleProcesses,
    createDevStackEnvironment,
    isDesktopMode,
    waitForPort,
} from './dev-stack-shared.mjs';
function cleanupStaleProcessesForStack(controller) {
    const devStackEnvironment = createDevStackEnvironment({
        ports: controller.ports,
        repositoryRoot: controller.repositoryRoot,
    });
    controller.update((snapshot) => {
        snapshot.staleCleanupCount =
            cleanupStaleProcesses({
                mode: controller.mode,
                ports: controller.ports,
                repositoryRoot: controller.repositoryRoot,
            }) +
            stopStaleDevPostgres(devStackEnvironment) +
            stopStaleDevObjectStorage(devStackEnvironment);
    });
}

export async function startDevStack(controller) {
    const watch = controller.watch ? ['--watch'] : [];
    cleanupStaleProcessesForStack(controller);
    assertDevStackPortsAvailable({
        mode: controller.mode,
        ports: controller.ports,
        repositoryRoot: controller.repositoryRoot,
    });

    const devStackEnvironment = createDevStackEnvironment({
        ports: controller.ports,
        repositoryRoot: controller.repositoryRoot,
    });
    const computerDirectory = path.join(controller.repositoryRoot, 'apps', 'computer');
    const serverDirectory = path.join(controller.repositoryRoot, 'apps', 'server');
    const websiteDirectory = path.join(controller.repositoryRoot, 'apps', 'website');
    const startupUiEnv = {
        ...devStackEnvironment,
        HAUS_STARTUP_UI: '1',
    };
    const serverUrl = `http://localhost:${controller.ports.hausPort}`;
    const websiteEnv = {
        ...startupUiEnv,
        VITE_HAUS_APP_ORIGIN: startupUiEnv.HAUS_APP_ORIGIN,
        VITE_HAUS_SERVER_ORIGIN: serverUrl,
    };
    let websiteReadyPromise = null;
    let desktopPrebuildPromise = null;

    const startWebsite = () => {
        if (!websiteReadyPromise) {
            controller.spawnProcess(
                'website',
                'bun',
                [
                    'x',
                    'vite',
                    '--host',
                    '127.0.0.1',
                    '--port',
                    String(controller.ports.websitePort),
                ],
                {
                    cwd: websiteDirectory,
                    env: websiteEnv,
                }
            );
            websiteReadyPromise = waitForPort(Number(controller.ports.websitePort)).then(() => {
                controller.update((snapshot) => {
                    snapshot.processes.website.status = 'running';
                });
            });
        }
    };

    const getDesktopEnv = () =>
        createDesktopDevEnvironment({
            devStackEnvironment,
            ports: controller.ports,
        });

    const startDesktopPrebuild = () => {
        if (!(isDesktopMode(controller.mode) && !desktopPrebuildPromise)) {
            return;
        }

        const desktopEnv = getDesktopEnv();
        const prebuildCommand = 'node scripts/build-macos-app-icon.mjs';
        desktopPrebuildPromise = controller.spawnBackgroundProcess(
            'desktop',
            prebuildCommand,
            desktopEnv
        );
    };

    startDesktopPrebuild();
    const postgres = prepareDevPostgres(devStackEnvironment, await reserveDevPostgresPort());
    const postgresChild = controller.spawnProcess('postgres', postgres.executable, postgres.args, {
        env: { ...startupUiEnv, ...postgresLocaleEnvironment() },
    });
    await waitForDevPostgres(postgres, postgresChild);
    controller.update((snapshot) => {
        snapshot.processes.postgres.status = 'running';
    });

    const runnerToken = createRunnerToken();
    const baseServerEnv = createDevServerEnvironment(
        startupUiEnv,
        controller.ports,
        postgres.databaseUrl,
        await startObjectStorage(controller, devStackEnvironment, startupUiEnv)
    );
    const serverEnv = runnerToken
        ? createRunnerServerEnvironment(baseServerEnv, runnerToken)
        : baseServerEnv;
    await prepareServerDatabase({
        devStackEnvironment,
        postgres,
        serverEnvironment: serverEnv,
        spawnBackgroundProcess: controller.spawnBackgroundProcess.bind(controller),
    });

    await prepareHostedMcps(controller.spawnBackgroundProcess.bind(controller), serverEnv);
    controller.spawnProcess('haus', 'bun', [...watch, 'src/haus-server.ts'], {
        cwd: serverDirectory,
        env: serverEnv,
    });
    await waitForPort(Number(controller.ports.hausPort));
    controller.update((snapshot) => {
        snapshot.processes.haus.status = 'running';
    });

    controller.spawnProcess('computer', 'bun', [...watch, 'src/index.ts', 'start'], {
        cwd: computerDirectory,
        env: {
            ...startupUiEnv,
            HAUS_COMPUTER_RESIDENT: '1',
            HAUS_COMPUTER_WATCH_ATTACHMENT_DAEMON: '1',
            HAUS_SERVER_ORIGIN: serverUrl,
        },
    });
    controller.update((snapshot) => {
        snapshot.processes.computer.status = 'running';
    });

    if (runnerToken) {
        const runnerOptions = createRunnerSpawnOptions({
            repositoryRoot: controller.repositoryRoot,
            runnerDataRoot: resolveRunnerDataRoot({
                baseEnvironment: devStackEnvironment,
                repositoryRoot: controller.repositoryRoot,
            }),
            runnerToken,
            serverUrl,
            startupEnvironment: startupUiEnv,
        });
        await controller.spawnBackgroundProcess(
            'runner',
            'bun apps/runner/src/antigravity/install-antigravity.ts',
            runnerOptions.env
        );
        controller.spawnProcess('runner', 'bun', [...watch, 'src/index.ts'], runnerOptions);
        controller.update((snapshot) => {
            snapshot.processes.runner.status = 'running';
        });
    }

    if (controller.mode !== 'headless') {
        startWebsite();
        await websiteReadyPromise;
    }

    if (isDesktopMode(controller.mode)) {
        if (desktopPrebuildPromise) {
            await desktopPrebuildPromise;
        }
        controller.spawnProcess('desktop', 'node', ['scripts/run-desktop-dev.mjs'], {
            env: getDesktopEnv(),
        });
        controller.update((snapshot) => {
            snapshot.processes.desktop.status = 'running';
        });
    }

    controller.maybeEnterSteadyState();
}

async function startObjectStorage(controller, devStackEnvironment, startupUiEnv) {
    if (!shouldRunDevObjectStorage(devStackEnvironment)) {
        controller.update((snapshot) => {
            snapshot.processes.storage.status = 'disabled';
        });
        return null;
    }
    const storage = prepareDevObjectStorage(
        devStackEnvironment,
        await reserveDevObjectStoragePort()
    );
    const child = controller.spawnProcess('storage', storage.executable, storage.args, {
        env: { ...startupUiEnv, ...storage.env },
    });
    await waitForDevObjectStorage(storage, child);
    controller.update((snapshot) => {
        snapshot.config.objectStorageUrl = storage.endpoint;
        snapshot.processes.storage.status = 'running';
    });
    return storage.endpoint;
}
