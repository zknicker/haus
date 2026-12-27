import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as z from 'zod';
import { estimateTokens } from '../turn/context-snapshot.ts';

const mostTokens = 64_000;
const summaryBytes = 10_240;
const summaryMessages = 10;
const bytesAroundMessage = 3;

const sentSchema = z.object({ bytes: z.number(), isOfTurn: z.boolean() });

const storedSchema = z.object({
    due: z.boolean(),
    messages: z.array(z.string()),
    sent: z.array(sentSchema),
    threadId: z.string(),
});

export class AntigravityMessages {
    private due = false;
    private messages: readonly string[] = [];
    private readonly path: string;
    private sent: readonly z.infer<typeof sentSchema>[] = [];

    constructor(
        agentDir: string,
        private readonly threadId: string
    ) {
        this.path = join(agentDir, 'antigravity', 'messages.json');
        const stored = read(this.path);
        if (stored?.threadId === threadId) {
            this.due = stored.due;
            this.messages = stored.messages;
            this.sent = stored.sent;
        }
    }

    beginTurn() {
        this.sent = this.sent.map(({ bytes }) => ({ bytes, isOfTurn: false }));
    }

    cutsTurn() {
        const share = fairShare(this.sent.map(({ bytes }) => bytes));
        return this.sent.some(({ bytes, isOfTurn }) => isOfTurn && bytes > share);
    }

    sending(text: string, { isOfTurn }: { isOfTurn: boolean }) {
        const bytes = Buffer.byteLength(text) + bytesAroundMessage;
        this.sent = [...this.sent, { bytes, isOfTurn }].slice(-summaryMessages);
        this.save();
    }

    add(text: string) {
        this.messages = latest([...this.messages, text]);
        this.save();
    }

    compacted() {
        this.due = true;
        this.save();
    }

    take() {
        if (!this.due) {
            return [];
        }
        this.due = false;
        this.save();
        return this.messages;
    }

    private save() {
        const { due, messages, path, sent, threadId } = this;
        const next = `${path}.next`;
        mkdirSync(dirname(path), { mode: 0o700, recursive: true });
        writeFileSync(next, JSON.stringify({ due, messages, sent, threadId }), { mode: 0o600 });
        renameSync(next, path);
    }
}

function fairShare(sizes: readonly number[]) {
    let left = summaryBytes;
    for (const [index, bytes] of sizes.toSorted((a, b) => a - b).entries()) {
        const share = left / (sizes.length - index);
        if (bytes > share) {
            return share;
        }
        left -= bytes;
    }
    return Number.POSITIVE_INFINITY;
}

function latest(messages: readonly string[]) {
    let tokens = 0;
    const cut = messages.findLastIndex((text) => {
        tokens += estimateTokens(text);
        return tokens > mostTokens;
    });
    return messages.slice(Math.min(cut + 1, messages.length - 1));
}

function read(path: string) {
    try {
        return storedSchema.parse(JSON.parse(readFileSync(path, 'utf8')));
    } catch (error) {
        if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
            return null;
        }
        throw error;
    }
}
