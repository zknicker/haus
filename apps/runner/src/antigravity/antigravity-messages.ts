import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as z from 'zod';
import { estimateTokens } from '../turn/context-snapshot.ts';

const mostTokens = 64_000;
const summaryBytes = 10_240;
const summaryMessages = 10;
const bytesAroundMessage = 3;

const messageSchema = z.object({ id: z.string(), text: z.string() });
const sentSchema = z.object({
    bytes: z.number(),
    hasStanding: z.boolean(),
    messageIds: z.array(z.string()),
});

const storedSchema = z.object({
    due: z.array(z.string()),
    messages: z.array(messageSchema),
    sent: z.array(sentSchema),
    threadId: z.string(),
});

export type AntigravityMessage = z.infer<typeof messageSchema>;

export class AntigravityMessages {
    private due: readonly string[] = [];
    private messages: readonly AntigravityMessage[] = [];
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

    get cut() {
        return this.messages.filter(({ id }) => this.due.includes(id));
    }

    cutDuring(turn: readonly AntigravityMessage[]) {
        const ofTurn = new Set(turn.map(({ id }) => id));
        const summarized = new Set(this.sent.flatMap(({ messageIds }) => messageIds));
        const own = this.cut.filter(({ id }) => ofTurn.has(id));
        const earlier = this.cut.filter(({ id }) => !ofTurn.has(id) && summarized.has(id));
        return { all: [...earlier, ...own], earlier: texts(earlier), ofTurn: texts(own) };
    }

    beginTurn() {
        this.sent = this.sent.map((sent) => ({ ...sent, hasStanding: false }));
    }

    add(text: string) {
        const message: AntigravityMessage = { id: crypto.randomUUID(), text };
        this.messages = latest([...this.messages, message]);
        this.save();
        return message;
    }

    sending(text: string, of: { hasStanding: boolean; messages: readonly AntigravityMessage[] }) {
        const sent = {
            bytes: Buffer.byteLength(text) + bytesAroundMessage,
            hasStanding: of.hasStanding,
            messageIds: of.messages.map(({ id }) => id),
        };
        this.sent = [...this.sent, sent].slice(-summaryMessages);
        this.save();
    }

    compacted() {
        const share = fairShare(this.sent.map(({ bytes }) => bytes));
        const whole = this.sent.filter(({ bytes }) => bytes <= share);
        const cut = this.messages.filter(
            ({ id }) => !whole.some(({ messageIds }) => messageIds.includes(id))
        );
        this.due = cut.map(({ id }) => id);
        this.save();
        return { keepsStanding: whole.some(({ hasStanding }) => hasStanding) };
    }

    gaveBack(messages: readonly AntigravityMessage[]) {
        const given = new Set(messages.map(({ id }) => id));
        this.due = this.due.filter((id) => !given.has(id));
        this.save();
    }

    private save() {
        const { due, messages, path, sent, threadId } = this;
        const next = `${path}.next`;
        mkdirSync(dirname(path), { mode: 0o700, recursive: true });
        writeFileSync(next, JSON.stringify({ due, messages, sent, threadId }), { mode: 0o600 });
        renameSync(next, path);
    }
}

export function texts(messages: readonly AntigravityMessage[]) {
    return messages.map(({ text }) => text);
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

function latest(messages: readonly AntigravityMessage[]) {
    let tokens = 0;
    const cut = messages.findLastIndex(({ text }) => {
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
