import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as z from 'zod';
import { loggedSummary, sentSummary } from './antigravity-summary.ts';

const mostBytes = 64_000;

const messageSchema = z.object({ id: z.string(), text: z.string() });

const storedSchema = z.object({
    due: z.array(z.string()),
    messages: z.array(messageSchema),
    threadId: z.string(),
});

export type AntigravityMessage = z.infer<typeof messageSchema>;

export class AntigravityMessages {
    private due: readonly string[] = [];
    private messages: readonly AntigravityMessage[] = [];
    private readonly path: string;

    constructor(
        agentDir: string,
        private readonly threadId: string,
        readonly processDir: string
    ) {
        this.path = join(agentDir, 'antigravity', 'messages.json');
        const stored = read(this.path);
        if (stored?.threadId === threadId) {
            this.due = stored.due;
            this.messages = stored.messages;
        }
    }

    get cut() {
        return this.messages.filter(({ id }) => this.due.includes(id));
    }

    cutDuring(turn: readonly AntigravityMessage[]) {
        const ofTurn = new Set(turn.map(({ id }) => id));
        const own = this.cut.filter(({ id }) => ofTurn.has(id));
        const earlier = this.cut.filter(({ id }) => !ofTurn.has(id));
        return { all: [...earlier, ...own], earlier: texts(earlier), ofTurn: texts(own) };
    }

    add(text: string) {
        const message: AntigravityMessage = { id: crypto.randomUUID(), text };
        this.messages = latest([...this.messages, message]);
        this.save();
        return message;
    }

    compactedInTurn() {
        const { processDir, threadId } = this;
        const summary = sentSummary(processDir, threadId) ?? loggedSummary(processDir, threadId);
        return this.keptIn(summary);
    }

    compactedWhileIdle() {
        return this.keptIn(loggedSummary(this.processDir, this.threadId));
    }

    gaveBack(messages: readonly AntigravityMessage[]) {
        const given = new Set(messages.map(({ id }) => id));
        this.due = this.due.filter((id) => !given.has(id));
        this.save();
    }

    private keptIn(summary: string | null) {
        if (summary !== null) {
            const cut = this.messages.filter(({ text }) => !summary.includes(text.trim()));
            this.due = cut.map(({ id }) => id);
            this.save();
        }
        return summary;
    }

    private save() {
        const { due, messages, path, threadId } = this;
        const next = `${path}.next`;
        mkdirSync(dirname(path), { mode: 0o700, recursive: true });
        writeFileSync(next, JSON.stringify({ due, messages, threadId }), { mode: 0o600 });
        renameSync(next, path);
    }
}

export function texts(messages: readonly AntigravityMessage[]) {
    return messages.map(({ text }) => text);
}

function latest(messages: readonly AntigravityMessage[]) {
    let bytes = 0;
    const cut = messages.findLastIndex(({ text }) => {
        bytes += Buffer.byteLength(text);
        return bytes > mostBytes;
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
