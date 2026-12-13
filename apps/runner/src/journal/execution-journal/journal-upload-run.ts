import type { AgentExecutionJournalAck, AgentExecutionJournalRecordsFrame } from '@haus/api';
import { frameSequence, type QueuedFrame } from './journal-upload-frames.ts';

export interface RunUpload {
    agentId: string;
    agentRoot: string;
    frames: Array<QueuedFrame & { sent: boolean }>;
    idle?: () => void;
    live: boolean;
    resendWhole: boolean;
    runId: string;
    runStartedAt: string;
    settlesAt: number | null;
    window: number;
}

export function createRunUpload(
    input: Pick<RunUpload, 'agentId' | 'agentRoot' | 'runId' | 'runStartedAt'>,
    options: { live: boolean; resendWhole: boolean; window: number }
) {
    const upload: RunUpload = { ...input, ...options, frames: [], settlesAt: null };
    return upload;
}

export function pumpRunUpload(
    run: RunUpload,
    send: (frame: AgentExecutionJournalRecordsFrame) => boolean
) {
    let inFlight = run.frames.filter(({ sent }) => sent).length;
    for (const queued of run.frames) {
        if (inFlight >= run.window) {
            return true;
        }
        if (!queued.sent) {
            queued.sent = send(queued.frame);
            if (!queued.sent) {
                return false;
            }
            inFlight += 1;
        }
    }
    return true;
}

export function acknowledgeRunUpload(run: RunUpload, ack: AgentExecutionJournalAck) {
    run.frames = run.frames.filter(({ frame }) => frameSequence(frame) !== ack.throughSequence);
    return run.frames.length === 0 && run.settlesAt !== null && !run.live;
}

export function queuedRunBytes(run: RunUpload) {
    return run.frames.reduce((total, { bytes }) => total + bytes, 0);
}
