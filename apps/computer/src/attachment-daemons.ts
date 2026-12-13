import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import {
    attachmentCredentialHash as hash,
    readAttachmentDaemonMarker,
} from './attachment-daemon-process.ts';
import { isTerminalUnlinked } from './attachment-recovery.ts';
import { drainAttachmentDaemon, stopAttachmentProcess } from './attachment-shutdown.ts';
import type { AttachmentRecord } from './attachment.ts';
import { computerAttachmentDaemonEntrypoint } from './build-identity.ts';
import { stdoutRenderer } from './cli/render.ts';
import { postComputerRoute } from './cli/server-request.ts';
import {
    dataRoot,
    findAttachment,
    listAttachments,
    readAttachment,
    attachmentDaemonProcesses,
} from './computer-cli-context.ts';
import {
    handsOffToResident,
    restartResidentService,
    startResidentService,
    stopResidentService,
} from './resident-service.ts';

export async function reportUnlinkedAttachment(attachment: AttachmentRecord) {
    if (!(await isTerminalUnlinked(dataRoot, attachment))) {
        return false;
    }
    console.log(
        stdoutRenderer.fail(
            `/${attachment.slug} needs setup — run haus-computer setup /${attachment.slug}.`
        )
    );
    process.exitCode = 1;
    return true;
}

export async function startAttachments(target: string | undefined) {
    if (await isStopped()) {
        return;
    }
    if (handsOffToResident()) {
        await handOffToResident();
        return;
    }
    if (target) {
        await startAttachmentDaemon(await requiredAttachment(target));
        return;
    }
    await Promise.all((await listAttachments()).map(startAttachmentDaemon));
}

export async function requiredAttachment(target: string | undefined) {
    if (!target?.startsWith('/')) {
        throw new Error('Choose a Server as /server-slug.');
    }
    const attachment = await findAttachment(target.slice(1));
    if (!attachment) {
        throw new Error(`This Haus Computer is not attached to ${target}.`);
    }
    return attachment;
}

export async function validate(record: AttachmentRecord) {
    const attachment = await readAttachment(record.serverId);
    if (!attachment) {
        throw new Error(`This Haus Computer is not attached to /${record.slug}.`);
    }
    await postComputerRoute(
        '/computer/validate',
        { credentialHash: hash(attachment.credential), serverId: attachment.serverId },
        attachment.serverOrigin
    );
}

export function stoppedPath() {
    return join(dataRoot, 'stopped');
}

async function isStopped() {
    try {
        await readFile(stoppedPath());
        return true;
    } catch {
        return false;
    }
}

export async function stopComputerService() {
    await mkdir(dataRoot, { mode: 0o700, recursive: true });
    await writeFile(stoppedPath(), '', { mode: 0o600 });
    await Promise.all((await listAttachments()).map(stopAttachmentDaemon));
    await stopResidentService();
}

export async function startAttachmentDaemon(attachment: AttachmentRecord) {
    if (await isTerminalUnlinked(dataRoot, attachment)) {
        return;
    }
    if (handsOffToResident()) {
        await handOffToResident();
        return;
    }
    const marker = await readAttachmentDaemonMarker(attachmentDaemonPath(attachment));
    const plan = await attachmentDaemonProcesses.planStart(
        marker,
        attachment.computerId,
        attachment.serverId
    );
    if (plan.kind === 'retain') {
        return;
    }
    if (plan.kind === 'restart') {
        await stopAttachmentProcess(plan.pid);
    }
    const entrypoint = computerAttachmentDaemonEntrypoint(attachment.serverId, {
        watch: process.env.HAUS_COMPUTER_WATCH_ATTACHMENT_DAEMON === '1',
    });
    const child = Bun.spawn([entrypoint.executable, ...entrypoint.args], {
        env: {
            ...process.env,
            HAUS_COMPUTER_DATA_ROOT: dataRoot,
            HAUS_COMPUTER_ATTACHMENT_DAEMON: '1',
        },
        stderr: 'inherit',
        stdin: 'ignore',
        stdout: 'inherit',
    });
    await writeFile(
        attachmentDaemonPath(attachment),
        `${JSON.stringify({ computerId: attachment.computerId, pid: child.pid })}\n`,
        { mode: 0o600 }
    );
    attachmentDaemonProcesses.recordStarted(attachment.serverId, child.pid);
    child.unref();
    void child.exited.then(async () => {
        attachmentDaemonProcesses.recordExited(attachment.serverId, child.pid);
        const marker = await readAttachmentDaemonMarker(attachmentDaemonPath(attachment));
        if (marker?.pid === child.pid) {
            await rm(attachmentDaemonPath(attachment), { force: true });
        }
    });
}

export async function stopAttachmentDaemon(attachment: AttachmentRecord) {
    const marker = await readAttachmentDaemonMarker(attachmentDaemonPath(attachment));
    const pid = await attachmentDaemonProcesses.verifiedPid(marker, attachment.serverId);
    if (pid) {
        await stopAttachmentProcess(pid);
    }
    await rm(attachmentDaemonPath(attachment), { force: true });
}

function attachmentDaemonPath(attachment: AttachmentRecord) {
    return join(dataRoot, 'servers', attachment.serverId, 'attachment-daemon.pid');
}

async function handOffToResident() {
    await rm(stoppedPath(), { force: true });
    await startResidentService(dataRoot);
}

export async function restartAfterUpdate() {
    await drainAttachmentDaemon();
    for (const attachment of await listAttachments()) {
        const marker = await readAttachmentDaemonMarker(attachmentDaemonPath(attachment));
        const pid = await attachmentDaemonProcesses.verifiedPid(marker, attachment.serverId);
        if (pid && pid !== process.pid) {
            await stopAttachmentProcess(pid);
        }
        await rm(attachmentDaemonPath(attachment), { force: true });
    }
    await restartResidentService(dataRoot);
    if (process.env.HAUS_COMPUTER_ATTACHMENT_DAEMON === '1') {
        process.exit(0);
    }
}

export async function reopenResidentService() {
    if (!(await isStopped())) {
        await startResidentService(dataRoot);
    }
}
