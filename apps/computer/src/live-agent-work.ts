import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import {
    inspectAttachmentDaemonProcess,
    readAttachmentDaemonMarker,
} from './attachment-daemon-process.ts';
import { createLedger } from './invocations/ledger.ts';
import { createProcessRecords } from './invocations/processes/process-records.ts';
import { createRunRecords } from './task-workspace/run-records.ts';

export interface LiveAgentWork {
    agentId: string;
    isLive(): Promise<boolean>;
}

export type LiveAgentWorkKind = 'command' | 'process';

export async function readLiveAgentWork(dataRoot: string, kind: LiveAgentWorkKind) {
    const serversRoot = join(dataRoot, 'servers');
    const serverIds = await readdir(serversRoot).catch((error: unknown) => {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return [];
        }
        throw error;
    });
    const lists = await Promise.all(
        serverIds.map((serverId) =>
            readServerWork(join(serversRoot, serverId), serverId, kind).catch((error: unknown) => {
                console.error(`Could not read live Agent work for ${serverId}.`, error);
                return [];
            })
        )
    );
    return lists.flat();
}

async function readServerWork(serverRoot: string, serverId: string, kind: LiveAgentWorkKind) {
    const marker = await readAttachmentDaemonMarker(join(serverRoot, 'attachment-daemon.pid'));
    const daemon = marker ? await inspectAttachmentDaemonProcess(marker.pid, serverId) : null;
    if (daemon?.kind !== 'verified') {
        return [];
    }
    const agentsRoot = join(serverRoot, 'agents');
    return kind === 'command'
        ? await liveCommands(agentsRoot)
        : [...(await liveProcesses(agentsRoot)), ...(await liveWorkspaceRuns(serverRoot))];
}

async function liveCommands(agentsRoot: string) {
    const ledger = createLedger(agentsRoot);
    const records = await ledger.list();
    return records
        .filter((record) => record.state === 'accepted')
        .map(({ agentId, invocationId }) => {
            const work: LiveAgentWork = {
                agentId,
                isLive: async () =>
                    (await ledger.read(agentId, invocationId))?.state === 'accepted',
            };
            return work;
        });
}

async function liveProcesses(agentsRoot: string) {
    const processes = createProcessRecords(agentsRoot);
    const records = await processes.list();
    return records
        .filter((record) => record.exitedAt === null)
        .map(({ agentId, processId }) => {
            const work: LiveAgentWork = {
                agentId,
                isLive: async () => (await processes.read(agentId, processId))?.exitedAt === null,
            };
            return work;
        });
}

async function liveWorkspaceRuns(serverRoot: string) {
    const records = createRunRecords(serverRoot);
    return (await records.left()).map(({ agentId, id }) => {
        const work: LiveAgentWork = {
            agentId,
            isLive: async () => (await records.left()).some((record) => record.id === id),
        };
        return work;
    });
}
