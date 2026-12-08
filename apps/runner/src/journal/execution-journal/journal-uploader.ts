import {
    type AgentExecutionJournalAck,
    type AgentExecutionJournalRecordsFrame,
    agentExecutionJournalAckSchema,
    EXECUTION_JOURNAL_RETENTION_DAYS,
    type ExecutionJournalDocument,
} from '@haus/api';
import { outlineExecutionJournal } from './execution-journal-outline.ts';
import type { JournalRecord } from './execution-journal-records.ts';
import { type ExecutionJournalSink, readComputerExecutionJournal } from './execution-journal.ts';
import {
    createJournalRecordPresenter,
    type JournalRecordPresenter,
} from './journal-record-presentation.ts';
import { fitRecord, packFrames } from './journal-upload-frames.ts';
import {
    clearJournalSynced,
    isJournalSynced,
    listUnsyncedJournals,
    markJournalSynced,
    type UnsyncedJournal,
} from './journal-upload-ledger.ts';
import {
    acknowledgeRunUpload,
    createRunUpload,
    pumpRunUpload,
    queuedRunBytes,
    type RunUpload,
} from './journal-upload-run.ts';

const defaultMaxQueuedBytes = 16 * 1024 * 1024;
const resendWindow = 2;
const retentionMs = EXECUTION_JOURNAL_RETENTION_DAYS * 24 * 60 * 60 * 1000;

export interface ExecutionJournalUploaderOptions {
    agentsDir: string;
    knownSecrets: readonly string[];
    log?: (message: string) => void;
    maxQueuedBytes?: number;
    now?: () => number;
    send(frame: AgentExecutionJournalRecordsFrame): boolean;
}

export class ExecutionJournalUploader {
    private readonly runs = new Map<string, RunUpload>();
    private online = false;
    private lastSequence = 0;
    private backfill: Promise<void> | null = null;
    private backfillWanted = false;
    private ledger = Promise.resolve();

    constructor(private readonly options: ExecutionJournalUploaderOptions) {}

    async journalSink(input: {
        agentId: string;
        agentRoot: string;
        runId: string;
    }): Promise<ExecutionJournalSink> {
        const present = await this.presenter(input.agentRoot);
        return {
            written: (records, document) => {
                try {
                    this.written(input, present, records, document);
                } catch (error) {
                    this.log(`journal upload of ${input.runId} failed: ${describe(error)}`);
                }
            },
        };
    }

    connected(): void {
        this.online = true;
        for (const run of this.runs.values()) {
            for (const queued of run.frames) {
                queued.sent = false;
            }
            this.pump(run);
        }
        this.startBackfill();
    }

    disconnected(): void {
        this.online = false;
        for (const run of this.runs.values()) {
            run.idle?.();
        }
    }

    receive(frame: unknown): boolean {
        const ack = agentExecutionJournalAckSchema.safeParse(frame);
        if (ack.success) {
            this.acknowledge(ack.data);
        }
        return ack.success;
    }

    acknowledge(ack: AgentExecutionJournalAck): void {
        const key = runKey(ack.agentId, ack.runId);
        const run = this.runs.get(key);
        if (!run) {
            return;
        }
        if (ack.status === 'refused') {
            this.log(`the Server refused journal records of ${ack.runId}`);
        }
        const settlesAt = run.settlesAt;
        if (!acknowledgeRunUpload(run, ack) || settlesAt === null) {
            this.pump(run);
            return;
        }
        this.runs.delete(key);
        this.updateLedger(() => markJournalSynced(run.agentRoot, run.runId, settlesAt));
        run.idle?.();
    }

    async drained(): Promise<void> {
        while (this.backfill) {
            await this.backfill;
        }
        await this.ledger;
    }

    private written(
        input: { agentId: string; agentRoot: string; runId: string },
        present: JournalRecordPresenter,
        records: readonly JournalRecord[],
        document: ExecutionJournalDocument
    ): void {
        const key = runKey(input.agentId, input.runId);
        const opens = records[0]?.type === 'open';
        let run = this.runs.get(key);
        if (opens || !run) {
            run?.idle?.();
            this.updateLedger(() => clearJournalSynced(input.agentRoot, input.runId));
            run = createRunUpload(
                { ...input, runStartedAt: document.startedAt },
                { live: true, resendWhole: !opens, window: Number.POSITIVE_INFINITY }
            );
            this.runs.set(key, run);
        }
        const finishing = records.some((record) => record.type === 'finish');
        run.live = !finishing;
        if (!run.resendWhole) {
            const outline = finishing ? outlineExecutionJournal(document) : undefined;
            this.enqueue(run, records.flatMap(present), outline, finishing);
        }
        if (run.resendWhole && finishing) {
            this.runs.delete(key);
            this.startBackfill();
        }
    }

    private enqueue(
        run: RunUpload,
        records: ReturnType<JournalRecordPresenter>,
        outline: AgentExecutionJournalRecordsFrame['outline'],
        settles: boolean
    ): void {
        const sequenced = records.map((record) => ({
            ...fitRecord(record),
            sequence: this.nextSequence(),
        }));
        const frames = packFrames({ ...run, outline, records: sequenced });
        run.frames.push(...frames.map((queued) => ({ ...queued, sent: false })));
        if (settles) {
            run.settlesAt = sequenced.at(-1)?.sequence ?? null;
        }
        if (
            run.live &&
            queuedRunBytes(run) > (this.options.maxQueuedBytes ?? defaultMaxQueuedBytes)
        ) {
            run.frames = [];
            run.resendWhole = true;
            this.log(`journal upload of ${run.runId} overflowed; it resends once settled`);
            return;
        }
        this.pump(run);
    }

    private pump(run: RunUpload): void {
        this.online &&= pumpRunUpload(run, (frame) => this.options.send(frame));
    }

    private startBackfill(): void {
        if (!this.online) {
            return;
        }
        if (this.backfill) {
            this.backfillWanted = true;
            return;
        }
        this.backfill = this.runBackfill()
            .catch((error) => this.log(`journal backfill failed: ${describe(error)}`))
            .finally(() => {
                this.backfill = null;
                if (this.backfillWanted) {
                    this.backfillWanted = false;
                    this.startBackfill();
                }
            });
    }

    private async runBackfill(): Promise<void> {
        await this.ledger;
        const journals = await listUnsyncedJournals({
            agentsDir: this.options.agentsDir,
            since: this.now() - retentionMs,
        });
        for (const journal of journals) {
            if (!this.online) {
                return;
            }
            await this.resend(journal);
        }
    }

    private async resend(journal: UnsyncedJournal): Promise<void> {
        const key = runKey(journal.agentId, journal.runId);
        // WARNING: a run stored after this pass listed it has its mark queued; resending it hangs.
        await this.ledger;
        if (this.runs.has(key) || (await isJournalSynced(journal.agentRoot, journal.runId))) {
            return;
        }
        const document = await readComputerExecutionJournal(journal.agentRoot, journal.runId);
        if (!document || this.runs.has(key)) {
            return;
        }
        const present = await this.presenter(journal.agentRoot);
        const run = createRunUpload(
            { ...journal, runStartedAt: document.startedAt },
            { live: false, resendWhole: false, window: resendWindow }
        );
        const idle = new Promise<void>((resolve) => {
            run.idle = resolve;
        });
        this.runs.set(key, run);
        const outline = outlineExecutionJournal(document);
        this.enqueue(run, present({ document, type: 'open' }), outline, true);
        await idle;
    }

    private presenter(agentRoot: string): Promise<JournalRecordPresenter> {
        return createJournalRecordPresenter({ agentRoot, knownSecrets: this.options.knownSecrets });
    }

    private updateLedger(change: () => Promise<void>): void {
        this.ledger = this.ledger
            .then(change)
            .catch((error) => this.log(`journal sync mark failed: ${describe(error)}`));
    }

    private nextSequence(): number {
        this.lastSequence = Math.max(this.lastSequence + 1, this.now() * 1000);
        return this.lastSequence;
    }

    private now(): number {
        return (this.options.now ?? Date.now)();
    }

    private log(message: string): void {
        (this.options.log ?? console.error)(`[haus] ${message}`);
    }
}

function runKey(agentId: string, runId: string): string {
    return `${agentId}/${runId}`;
}

function describe(error: unknown): string {
    return error instanceof Error ? error.message : String(error);
}
