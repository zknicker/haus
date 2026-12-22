import type { EntryRecord, LiveState } from '@earendil-works/pi-durable';
import { compactionFacts, type TurnEvent } from '../turn/turn-event.ts';

export class PiCompactions {
    private open: { readonly taskId: number; readonly toolCallId: string } | null = null;

    finished(entry: EntryRecord, live: LiveState, summary: string | undefined) {
        const trigger = (entry.data as { reason?: string } | undefined)?.reason;
        const settles = this.open && !isRunning(live, this.open.taskId) ? this.open : null;
        const facts = compactionFacts(settles?.toolCallId ?? `pi-compaction-${entry.id}`);
        const events: TurnEvent[] = [];
        if (!settles) {
            events.push({ ...facts, input: {}, type: 'tool-call' });
        }
        events.push({ ...facts, output: { summary, trigger }, type: 'tool-result' });
        this.open = settles ? null : this.open;
        return events;
    }

    observe(live: LiveState) {
        const events: TurnEvent[] = [];
        if (this.open && !isRunning(live, this.open.taskId)) {
            const failure = live.compactionFailure;
            events.push({
                ...compactionFacts(this.open.toolCallId),
                error:
                    failure?.taskId === this.open.taskId
                        ? failure.error
                        : 'The compaction ended without a summary.',
                type: 'tool-error',
            });
            this.open = null;
        }
        const blocking = live.compactions?.find((compaction) => compaction.blocking);
        if (blocking && !this.open) {
            const toolCallId = `pi-compaction-task-${blocking.taskId}`;
            this.open = { taskId: blocking.taskId, toolCallId };
            events.push({ ...compactionFacts(toolCallId), input: {}, type: 'tool-call' });
        }
        return events;
    }
}

function isRunning(live: LiveState, taskId: number) {
    return live.compactions?.some((compaction) => compaction.taskId === taskId) ?? false;
}
