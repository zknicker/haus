import { compactionFacts, type TurnEvent } from '../turn/turn-event.ts';
import type { ClaudeSystemMessage, ParsedClaudeMessage } from './claude-messages.ts';

export class ClaudeCompactions {
    private callId: string | null = null;
    private finished: Record<string, unknown> | null = null;

    constructor(private readonly newId: () => string) {}

    beginTurn() {
        this.callId = null;
    }

    boundary(metadata: ClaudeSystemMessage['compact_metadata']) {
        this.finished = {
            trigger: metadata?.trigger,
            ...(metadata?.pre_tokens === undefined ? {} : { tokensBefore: metadata.pre_tokens }),
            ...(metadata?.post_tokens === undefined ? {} : { tokensAfter: metadata.post_tokens }),
        };
    }

    status(message: ClaudeSystemMessage) {
        const events: TurnEvent[] = [];
        if (message.status === 'compacting' && !this.callId) {
            this.callId = `claude-compaction-${this.newId()}`;
            events.push({ ...compactionFacts(this.callId), input: {}, type: 'tool-call' });
        } else if (message.compact_result === 'failed' && this.callId) {
            events.push({
                ...compactionFacts(this.callId),
                error: message.compact_error ?? 'Claude Code could not compact the conversation.',
                type: 'tool-error',
            });
            this.callId = null;
        }
        return events;
    }

    summarized(summary: string) {
        return this.finished ? this.settle({ ...this.finished, summary }) : [];
    }

    flush({ message }: ParsedClaudeMessage) {
        const summaryMayFollow =
            message.kind === 'conversation' &&
            message.message.type === 'user' &&
            typeof message.message.message.content === 'string';
        return this.finished && !summaryMayFollow ? this.settle(this.finished) : [];
    }

    private settle(output: Record<string, unknown>) {
        const facts = compactionFacts(this.callId ?? `claude-compaction-${this.newId()}`);
        const events: TurnEvent[] = [];
        if (!this.callId) {
            events.push({ ...facts, input: {}, type: 'tool-call' });
        }
        events.push({ ...facts, output, type: 'tool-result' });
        this.callId = null;
        this.finished = null;
        return events;
    }
}
