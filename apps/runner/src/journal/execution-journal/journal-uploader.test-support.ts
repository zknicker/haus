import { afterEach } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { AgentExecutionJournalAck, AgentExecutionJournalRecordsFrame } from '@haus/api';
import { createComputerExecutionJournal } from './execution-journal.ts';
import { listUnsyncedJournals } from './journal-upload-ledger.ts';
import { ExecutionJournalUploader } from './journal-uploader.ts';

const roots: string[] = [];
afterEach(async () => {
    await Promise.all(roots.splice(0).map((root) => rm(root, { force: true, recursive: true })));
});

export type UploadHarness = Awaited<ReturnType<typeof uploadHarness>>;

export async function uploadHarness(options: { maxQueuedBytes?: number; now?: () => number } = {}) {
    const dataRoot = await mkdtemp(join(tmpdir(), 'haus-journal-upload-'));
    roots.push(dataRoot);
    const agentsDir = join(dataRoot, 'servers', 'srv_up', 'agents');
    const sent: AgentExecutionJournalRecordsFrame[] = [];
    const waiters = new Set<{ check: () => boolean; resolve: () => void }>();
    let accepting = true;
    const uploader = new ExecutionJournalUploader({
        agentsDir,
        knownSecrets: [],
        log: () => undefined,
        send: (frame) => {
            if (accepting) {
                sent.push(structuredClone(frame));
                wake(waiters);
            }
            return accepting;
        },
        ...options,
    });
    const acknowledge = (
        frames: readonly AgentExecutionJournalRecordsFrame[],
        status: AgentExecutionJournalAck['status'] = 'stored'
    ) => {
        for (const frame of frames) {
            uploader.acknowledge({
                agentId: frame.agentId,
                runId: frame.runId,
                status,
                throughSequence: frame.records.at(-1)?.sequence ?? 0,
                type: 'agent-execution-journal-ack',
            });
        }
    };
    return {
        acknowledge,
        ackAll: () => acknowledge(sent.splice(0)),
        agentRoot: (agentId: string) => join(agentsDir, agentId),
        agentsDir,
        sent,
        uploader,
        offline() {
            accepting = false;
            uploader.disconnected();
        },
        online() {
            accepting = true;
            uploader.connected();
        },
        unsynced: () => listUnsyncedJournals({ agentsDir, since: 0 }),
        until(check: () => boolean) {
            if (check()) {
                return Promise.resolve();
            }
            return new Promise<void>((resolve) => {
                waiters.add({ check, resolve });
            });
        },
    };
}

export async function liveJournal(h: UploadHarness, agentId: string, runId: string) {
    const agentRoot = h.agentRoot(agentId);
    return createComputerExecutionJournal(
        { agentRoot, runId },
        await h.uploader.journalSink({ agentId, agentRoot, runId })
    );
}

export function uploadedRecords(frames: readonly AgentExecutionJournalRecordsFrame[]) {
    return frames.flatMap((frame) => frame.records);
}

function wake(waiters: Set<{ check: () => boolean; resolve: () => void }>) {
    for (const waiter of waiters) {
        if (waiter.check()) {
            waiters.delete(waiter);
            waiter.resolve();
        }
    }
}
