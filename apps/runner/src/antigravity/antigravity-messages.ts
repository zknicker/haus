import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as z from 'zod';
import { estimateTokens } from '../turn/context-snapshot.ts';

const mostTokens = 64_000;

const storedSchema = z.object({
    due: z.boolean(),
    messages: z.array(z.string()),
    threadId: z.string(),
});

export class AntigravityMessages {
    private due = false;
    private messages: readonly string[] = [];
    private readonly path: string;

    constructor(
        agentDir: string,
        private readonly threadId: string
    ) {
        this.path = join(agentDir, 'antigravity', 'messages.json');
        const stored = read(this.path);
        if (stored?.threadId === threadId) {
            this.due = stored.due;
            this.messages = stored.messages;
        }
    }

    get length() {
        return this.messages.join('').length;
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
        const { due, messages, path, threadId } = this;
        const next = `${path}.next`;
        mkdirSync(dirname(path), { mode: 0o700, recursive: true });
        writeFileSync(next, JSON.stringify({ due, messages, threadId }), { mode: 0o600 });
        renameSync(next, path);
    }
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
