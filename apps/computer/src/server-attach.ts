import { attachmentCredentialHash as hash } from './attachment-daemon-process.ts';
import { stopAttachmentDaemon, startAttachmentDaemon, validate } from './attachment-daemons.ts';
import {
    archiveUnlinkedAttachment,
    needsNewAttachment,
    clearTerminalUnlinked,
} from './attachment-recovery.ts';
import {
    getOrCreatePendingAttachment,
    readPendingAttachment,
    removePendingAttachment,
} from './attachment-state.ts';
import type { Attachment, AttachmentRecord } from './attachment.ts';
import { stdoutRenderer } from './cli/render.ts';
import { ComputerRequestError, postComputerRoute } from './cli/server-request.ts';
import { dataRoot, serverOrigin, findAttachment, writeAttachment } from './computer-cli-context.ts';
import {
    completeComputerLogin,
    ensureComputerLoginSession,
    readComputerLoginSession,
    resolveComputerLogin,
    runComputerLogin,
} from './login.ts';

interface AttachResponse {
    computerId: string;
    idempotent: boolean;
    serverId: string;
    slug: string;
}

export async function resumeOrSetupServer(slug: string) {
    const current = await findAttachment(slug);
    if (current) {
        try {
            await validate(current);
            await clearTerminalUnlinked(dataRoot, current);
            const pending = await readPendingAttachment(dataRoot, slug);
            if (pending) {
                const session = await readComputerLoginSession(dataRoot);
                if (session?.origin === pending.origin) {
                    await completeComputerLogin(
                        await ensureComputerLoginSession({ dataRoot, session })
                    );
                }
            }
            await removePendingAttachment(dataRoot, slug);
            await startAttachmentDaemon(current);
            console.log(stdoutRenderer.ok(`Haus Computer resumed /${slug}.`));
            return;
        } catch (error) {
            if (!needsNewAttachment(error)) {
                throw error;
            }
        }
    }
    await setupServer(slug, current);
}

export function serverSlugFromTarget(target: string) {
    const slug = target.slice(1);
    if (slug.length < 2 || slug.length > 32 || !/^[a-z0-9](?:[a-z0-9-]*[a-z0-9])?$/u.test(slug)) {
        throw new Error('A Server address uses 2–32 lowercase letters, numbers, and hyphens.');
    }
    return slug;
}

export async function attachServer(slug: string) {
    const session = await resolveComputerLogin({
        allowLogin: false,
        dataRoot,
        serverOrigin,
    });
    const current = await findAttachment(slug);
    if (current) {
        await validate(current);
        await clearTerminalUnlinked(dataRoot, current);
        await removePendingAttachment(dataRoot, slug);
        await startAttachmentDaemon(current);
        console.log(stdoutRenderer.ok(`Haus Computer resumed /${slug}.`));
        return;
    }
    const issued = await issueAttachment(slug, session);
    await writeAttachment(issued.attachment);
    await removePendingAttachment(dataRoot, slug);
    await startAttachmentDaemon(issued.attachment);
    console.log(stdoutRenderer.ok(`Haus Computer attached to /${slug}.`));
}

async function setupServer(slug: string, current: AttachmentRecord | null) {
    let session = await resolveComputerLogin({
        allowLogin: true,
        complete: false,
        dataRoot,
        purpose: 'setup',
        serverOrigin,
    });

    let issued: Awaited<ReturnType<typeof issueAttachment>>;
    try {
        issued = await issueAttachment(slug, session);
    } catch (cause) {
        if (!isComputerLoginRequestFailure(cause)) {
            throw cause;
        }
        session = await runComputerLogin({
            complete: false,
            dataRoot,
            purpose: 'setup',
            replace: true,
            serverOrigin,
        });
        issued = await issueAttachment(slug, session);
    }

    if (current) {
        await stopAttachmentDaemon(current);
        const archivedPath = await archiveUnlinkedAttachment(dataRoot, current);
        console.log(`Archived the stale Computer attachment at ${archivedPath}.`);
    }
    await writeAttachment(issued.attachment);
    await completeComputerLogin(session);
    await removePendingAttachment(dataRoot, slug);
    await startAttachmentDaemon(issued.attachment);
    console.log(stdoutRenderer.ok(`Haus Computer attached to /${slug}.`));
}

async function issueAttachment(
    slug: string,
    session: Awaited<ReturnType<typeof resolveComputerLogin>>
) {
    const pending = await getOrCreatePendingAttachment({
        dataRoot,
        origin: session.origin,
        slug,
    });
    const response = await postComputerRoute<AttachResponse>(
        '/computer/attach',
        {
            accessToken: session.accessToken,
            credentialHash: hash(pending.credential),
            idempotencyKey: pending.idempotencyKey,
            slug,
        },
        session.origin
    );
    if (
        typeof response.computerId !== 'string' ||
        typeof response.serverId !== 'string' ||
        response.slug !== slug ||
        typeof response.idempotent !== 'boolean'
    ) {
        throw new Error('Server returned an invalid Computer attachment.');
    }
    return {
        attachment: {
            computerId: response.computerId,
            credential: pending.credential,
            serverId: response.serverId,
            serverOrigin: session.origin,
            slug,
        } satisfies Attachment,
        pending,
    };
}

function isComputerLoginRequestFailure(cause: unknown) {
    return (
        cause instanceof ComputerRequestError &&
        (cause.status === 401 || cause.code?.startsWith('computer_login_') === true)
    );
}
