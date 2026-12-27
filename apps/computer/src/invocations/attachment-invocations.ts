import { join } from 'node:path';
import {
    agentFenceCommandSchema,
    type DevServer,
    devServerStopRequestSchema,
    invocationCommandSchemas,
} from '@haus/api';
import { sendAgentHeld } from '../agent-held.ts';
import { applyBrowserPolicy, closeAgentBrowserSession } from '../browser/agent-command.ts';
import { attachmentSetups } from '../checkout-setup/attachment-setups.ts';
import { agentDesktopToolsRoot } from '../desktop/agent-desktop-binary.ts';
import { driveSyncFrames } from '../drive/drive-sync-frames.ts';
import { screenControl } from '../live/control.ts';
import { removeArchivedWorktrees } from '../repos/agent-worktrees.ts';
import { bashRunner } from './bash.ts';
import { createBrowserRunner } from './browser.ts';
import { createDesktopRunner } from './desktop.ts';
import { editRunner } from './editor.ts';
import { fileReadRunner, fileWriteRunner, viewImageRunner } from './files.ts';
import { createInvocationHandler } from './handler.ts';
import type { InvocationHandler } from './operation.ts';
import { createInvocationPayloads } from './payloads.ts';
import { processKillRunner, processReadRunner } from './processes/process-runners.ts';
import { createRepoCheckoutRunner } from './repo-checkout.ts';

interface AttachmentInvocations {
    connected: () => void;
    disconnected: () => void;
    fence: (agentId: string) => Promise<void>;
    ownsDevServer: (server: DevServer) => Promise<boolean>;
    receive: (frame: unknown) => boolean;
}

type Arrival =
    | { kind: 'connected' }
    | { kind: 'disconnected' }
    | { agentId: string; fenced: () => void; kind: 'fence' }
    | { frame: unknown; kind: 'frame' };

const frameTypes = new Set<unknown>([
    ...invocationCommandSchemas.map((schema) => schema.shape.type.value),
    agentFenceCommandSchema.shape.type.value,
    devServerStopRequestSchema.shape.type.value,
]);

const attachments = new Map<string, AttachmentInvocations>();

export function attachmentInvocations(
    dataRoot: string,
    attachment: { credential: string; serverId: string; serverOrigin: string },
    daemonWork: {
        send(frame: unknown): boolean;
        track<Result>(operation: Promise<Result>): Promise<Result>;
    }
) {
    const existing = attachments.get(attachment.serverId);
    if (existing) {
        return existing;
    }
    const serverRoot = join(dataRoot, 'servers', attachment.serverId);
    const driveSync = driveSyncFrames(join(serverRoot, 'agents'), attachment, {
        track: (operation) => daemonWork.track(operation),
    });
    const setups = attachmentSetups({ dataRoot, serverId: attachment.serverId });
    let handler: InvocationHandler | null = null;
    const arrivals: Arrival[] = [];
    const deliver = (ready: InvocationHandler, arrival: Arrival) => {
        if (arrival.kind === 'frame') {
            ready.receive(arrival.frame);
            return;
        }
        if (arrival.kind === 'fence') {
            void ready.fence(arrival.agentId).then(arrival.fenced);
            return;
        }
        if (arrival.kind === 'disconnected') {
            ready.disconnected();
            return;
        }
        void ready.connected().catch(logFailure);
    };
    const created: AttachmentInvocations = {
        connected: () => {
            void sendAgentHeld(
                (frame) => daemonWork.send(frame),
                dataRoot,
                attachment.serverId
            ).catch(logFailure);
            if (handler) {
                deliver(handler, { kind: 'connected' });
                return;
            }
            arrivals.push({ kind: 'connected' });
        },
        disconnected: () => {
            applyBrowserPolicy(join(serverRoot, 'browser'), null);
            if (handler) {
                deliver(handler, { kind: 'disconnected' });
                return;
            }
            arrivals.push({ kind: 'disconnected' });
        },
        fence: (agentId) => {
            if (handler) {
                return handler.fence(agentId);
            }
            const { promise, resolve } = Promise.withResolvers<void>();
            arrivals.push({ agentId, fenced: resolve, kind: 'fence' });
            return promise;
        },
        ownsDevServer: async (server) => (await handler?.ownsDevServer(server)) ?? false,
        receive: (frame) => {
            if (driveSync.receive(frame)) {
                return true;
            }
            if (!isInvocationFrame(frame)) {
                return false;
            }
            if (handler) {
                handler.receive(frame);
                return true;
            }
            arrivals.push({ frame, kind: 'frame' });
            return true;
        },
    };
    attachments.set(attachment.serverId, created);
    createInvocationHandler({
        agentsRoot: join(serverRoot, 'agents'),
        payloadsFor: (invocationId) =>
            createInvocationPayloads({
                credential: attachment.credential,
                invocationId,
                serverOrigin: attachment.serverOrigin,
            }),
        releaseBrowser: (agentId) =>
            closeAgentBrowserSession({ agentId, browserRoot: join(serverRoot, 'browser') }),
        releaseWorktrees: (agentId, generation) =>
            removeArchivedWorktrees({
                agentId,
                dataRoot,
                generation,
                serverId: attachment.serverId,
            }),
        runners: {
            bash: bashRunner,
            browser: screenControl.wrap(
                'browser',
                attachment.serverId,
                (frame) => daemonWork.send(frame),
                createBrowserRunner({ browserRoot: join(serverRoot, 'browser') })
            ),
            desktop: screenControl.wrap(
                'desktop',
                attachment.serverId,
                (frame) => daemonWork.send(frame),
                createDesktopRunner({ toolsRoot: agentDesktopToolsRoot(dataRoot) })
            ),
            edit: editRunner,
            'file-read': fileReadRunner,
            'file-write': fileWriteRunner,
            'process-kill': processKillRunner,
            'process-read': processReadRunner,
            'repo-checkout': createRepoCheckoutRunner(join(serverRoot, 'agents'), setups),
            'view-image': viewImageRunner,
        },
        send: (frame) => daemonWork.send(frame),
        stopSetups: setups.stopAgent,
    }).then(
        (ready) => {
            handler = ready;
            for (const arrival of arrivals.splice(0)) {
                deliver(ready, arrival);
            }
        },
        (error) => {
            attachments.delete(attachment.serverId);
            for (const arrival of arrivals.splice(0)) {
                if (arrival.kind === 'fence') {
                    arrival.fenced();
                }
            }
            logFailure(error);
        }
    );
    return created;
}

function isInvocationFrame(frame: unknown) {
    return (
        typeof frame === 'object' && frame !== null && 'type' in frame && frameTypes.has(frame.type)
    );
}

function logFailure(error: unknown) {
    console.error(error instanceof Error ? error.message : error);
}
