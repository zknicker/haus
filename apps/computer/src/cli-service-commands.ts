import { rm } from 'node:fs/promises';
import { join } from 'node:path';
import { connect } from './attachment-connection.ts';
import { readAttachmentWhenAvailable } from './attachment-credential-wait.ts';
import { runAttachmentDaemon } from './attachment-daemon-loop.ts';
import { AttachmentDaemonWork } from './attachment-daemon-work.ts';
import {
    stopAttachmentDaemon,
    startAttachmentDaemon,
    validate,
    reportUnlinkedAttachment,
    startAttachments,
    requiredAttachment,
    stoppedPath,
    stopComputerService,
    restartAfterUpdate,
} from './attachment-daemons.ts';
import { recordManagementCommandForAttachments } from './attachment-management-reports.ts';
import { markTerminalUnlinked } from './attachment-recovery.ts';
import { withAttachmentShutdown } from './attachment-shutdown.ts';
import { recordAttachmentManagementEvent } from './attachment-system-event-outbox.ts';
import { computerVersion } from './build-identity.ts';
import { printIncompleteCommand } from './cli-incomplete-command.ts';
import { stdoutRenderer } from './cli/render.ts';
import { isComputerMachineUnlinked } from './cli/server-request.ts';
import { dataRoot, readAttachment, readAttachmentRecord } from './computer-cli-context.ts';
import { guardDevDaemonMemory } from './daemon-memory-guard.ts';
import { withDaemonRuntime } from './daemon-runtime.ts';
import { readComputerLoginSession, revokeComputerLoginSession } from './login.ts';
import { finishRestart, recoverInterruptedUpdate } from './update-recovery.ts';
import {
    isNewerVersion,
    readProductionRelease,
    rollbackComputer,
    runSignedUpdate,
} from './update.ts';
import { createUpgradeRenderer, describeConcurrentUpdate } from './upgrade-render.ts';

export async function runUpgrade(target: string | undefined) {
    if (target === '--rollback') {
        await rollbackComputer({
            onPhase: (phase) => {
                console.log(
                    phase === 'restoring'
                        ? 'Restoring the previous verified Haus Computer app…'
                        : 'Restarting Haus Computer…'
                );
            },
            restart: restartAfterUpdate,
        });
        await recordManagementCommandForAttachments(dataRoot, 'rollback');
        console.log(stdoutRenderer.ok('Haus Computer restored the previous verified app.'));
        return;
    }
    console.log('Checking for the latest Haus Computer release…');
    const release = await readProductionRelease();
    if (!isNewerVersion(release.release.version, computerVersion)) {
        console.log(
            stdoutRenderer.ok(`Haus Computer ${computerVersion} is already the latest release.`)
        );
        return;
    }
    const renderer = createUpgradeRenderer({
        isTTY: process.stdout.isTTY === true,
        write: (text) => process.stdout.write(text),
    });
    const outcome = await runSignedUpdate({
        dataRoot,
        onProgress: (update) => renderer.observe(update),
        release,
        restart: restartAfterUpdate,
    });
    renderer.finish();
    if (outcome.status === 'already-running') {
        console.log(stdoutRenderer.warn(describeConcurrentUpdate(outcome.progress)));
        return;
    }
    await recordManagementCommandForAttachments(dataRoot, 'upgrade');
    console.log(
        stdoutRenderer.ok(
            `Haus Computer ${outcome.version} is installed. The Computer service is restarting.`
        )
    );
}

export async function runLogout() {
    const session = await readComputerLoginSession(dataRoot);
    let revocationFailure: unknown;
    try {
        if (session) {
            await revokeComputerLoginSession(session);
        }
    } catch (cause) {
        revocationFailure = cause;
    }
    await rm(join(dataRoot, 'login.json'), { force: true });
    await stopComputerService();
    if (revocationFailure) {
        const detail =
            revocationFailure instanceof Error
                ? revocationFailure.message
                : String(revocationFailure);
        throw new Error(
            `Haus Computer logged out locally, but Server-side revocation failed: ${detail}`
        );
    }
    console.log(stdoutRenderer.ok('Haus Computer logged out.'));
}

export async function runStart(target: string | undefined) {
    await recoverInterruptedUpdate(dataRoot);
    await finishRestart(dataRoot);
    await rm(stoppedPath(), { force: true });
    const targetAttachment = target ? await requiredAttachment(target) : null;
    if (targetAttachment && (await reportUnlinkedAttachment(targetAttachment))) {
        return;
    }
    await startAttachments(target);
    if (targetAttachment) {
        await recordAttachmentManagementEvent(dataRoot, targetAttachment.serverId, 'start');
    } else {
        await recordManagementCommandForAttachments(dataRoot, 'start');
    }
    if (process.env.HAUS_COMPUTER_RESIDENT === '1') {
        for (;;) {
            await Bun.sleep(500);
            try {
                await startAttachments(target);
            } catch (error) {
                console.error(error instanceof Error ? error.message : String(error));
            }
        }
    }
    console.log(stdoutRenderer.ok(target ? `Started ${target}.` : 'Haus Computer started.'));
}

export async function runStop(target: string | undefined) {
    if (target) {
        const attachment = await requiredAttachment(target);
        await stopAttachmentDaemon(attachment);
        await recordAttachmentManagementEvent(dataRoot, attachment.serverId, 'stop');
        console.log(stdoutRenderer.ok(`Stopped ${target}.`));
        return;
    }
    await stopComputerService();
    await recordManagementCommandForAttachments(dataRoot, 'stop');
    console.log(stdoutRenderer.ok('Haus Computer stopped.'));
}

export async function runRestart(target: string | undefined, headerPrinted: boolean) {
    if (!target) {
        await printIncompleteCommand('restart', headerPrinted);
        return;
    }
    const attachment = await requiredAttachment(target);
    if (await reportUnlinkedAttachment(attachment)) {
        return;
    }
    await stopAttachmentDaemon(attachment);
    await startAttachmentDaemon(attachment);
    await recordAttachmentManagementEvent(dataRoot, attachment.serverId, 'restart');
    console.log(stdoutRenderer.ok(`Restarted /${attachment.slug}.`));
}

export async function runAttachmentDaemonCommand(target: string | undefined) {
    const attachment = await readAttachmentWhenAvailable(() => readAttachment(target), {
        dataRoot,
        log: (message) => console.error(message),
        serverId: target,
    });
    if (!attachment) {
        throw new Error('This Server is not attached to this Haus Computer.');
    }
    await finishRestart(dataRoot);
    guardDevDaemonMemory(attachment.slug);
    process.exitCode = await withDaemonRuntime(async (runtime) => {
        const partition = { dataRoot, serverId: attachment.serverId };
        const daemonWork = new AttachmentDaemonWork(runtime);
        return withAttachmentShutdown(daemonWork, runtime, partition, () =>
            runAttachmentDaemon(runtime, {
                attachmentExists: async () => (await readAttachmentRecord(target)) !== null,
                connect: () => connect(attachment, runtime, daemonWork),
                isTerminalUnlinkedError: isComputerMachineUnlinked,
                log: (message) => console.error(`/${attachment.slug}: ${message}`),
                markTerminalUnlinked: () => markTerminalUnlinked(dataRoot, attachment),
                oneshot: process.env.HAUS_COMPUTER_ONESHOT === '1',
                validate: () => validate(attachment),
            })
        );
    });
}
