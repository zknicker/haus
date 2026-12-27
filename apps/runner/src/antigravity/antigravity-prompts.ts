import * as z from 'zod';
import type { AcpClient, AcpUpdate } from './acp-client.ts';
import { AcpError } from './acp-client.ts';
import { promptParts } from './antigravity-prompt.ts';

const waitsForPermission = /waiting for a permission or question answer/u;
const isStopping = /is being cancelled/u;
const answerSchema = z.object({ stopReason: z.string() });
const toolStatus = z.object({ status: z.string(), toolCallId: z.string() });

interface Prompt {
    readonly placed: (isPlaced: boolean) => void;
    readonly consumed?: () => void;
    readonly text: string;
}

export class AntigravityPrompts {
    private readonly asking = new Set<string>();
    private readonly waiting: Prompt[] = [];
    private askedSinceSent = false;
    private awaitsPermission = false;
    private closed = false;
    private running = 0;
    private unplaced: Prompt | null = null;

    constructor(
        private readonly deps: {
            readonly answered: (stopReason: string) => void;
            readonly client: AcpClient;
            readonly failed: (error: unknown) => void;
            readonly threadId: string;
        }
    ) {}

    get isDone() {
        return this.running === 0 && this.waiting.length === 0;
    }

    get unsent() {
        return this.waiting.map(({ text }) => text);
    }

    add(text: string, consumed?: () => void) {
        const placed = Promise.withResolvers<boolean>();
        this.waiting.push({ consumed, placed: placed.resolve, text });
        this.sendNext();
        return placed.promise;
    }

    permissionAnswered(toolCallId: string) {
        this.askedSinceSent = true;
        this.awaitsPermission = false;
        this.asking.add(toolCallId);
    }

    updated(update: AcpUpdate) {
        const tool = toolStatus.safeParse(update).data;
        if (tool && tool.status !== 'pending' && this.asking.delete(tool.toolCallId)) {
            this.sendNext();
        }
    }

    close() {
        this.closed = true;
        this.unplaced?.placed(false);
        for (const { placed } of this.waiting) {
            placed(false);
        }
    }

    private sendNext() {
        if (this.closed || this.unplaced || this.awaitsPermission || this.asking.size > 0) {
            return;
        }
        const next = this.waiting.shift();
        if (next) {
            void this.send(next);
        }
    }

    private async send(prompt: Prompt) {
        const { client, threadId } = this.deps;
        this.askedSinceSent = false;
        this.running += 1;
        if (this.running === 1) {
            prompt.placed(true);
        } else {
            this.unplaced = prompt;
        }
        try {
            const answer = await client.request('session/prompt', {
                prompt: promptParts(prompt.text),
                sessionId: threadId,
            });
            this.answered(prompt, answerSchema.parse(answer).stopReason);
        } catch (error) {
            this.refused(prompt, error);
        }
    }

    private answered(prompt: Prompt, stopReason: string) {
        this.running -= 1;
        this.unplaced?.placed(true);
        this.unplaced = null;
        if (this.running === 0) {
            this.asking.clear();
            this.awaitsPermission = false;
        }
        prompt.consumed?.();
        this.deps.answered(stopReason);
        this.sendNext();
    }

    // WARNING: Antigravity can ask for a permission while a prompt is on its way, and then refuses that prompt.
    private refused(prompt: Prompt, error: unknown) {
        const text = error instanceof AcpError ? error.message : '';
        if (!(waitsForPermission.test(text) || (this.closed && isStopping.test(text)))) {
            this.deps.failed(error);
            return;
        }
        this.awaitsPermission = !this.askedSinceSent;
        this.running -= 1;
        this.unplaced = null;
        this.waiting.unshift(prompt);
        this.sendNext();
    }
}
