import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import * as z from 'zod';
import { loggedSummary, type ReadSummary, sentSummary } from './antigravity-summary.ts';

const mostEarlierBytes = 64_000;
const headCharacters = 100;

const messageSchema = z.object({ id: z.string(), text: z.string() });

const storedSchema = z.object({
    due: z.array(z.string()),
    messages: z.array(messageSchema),
    threadId: z.string(),
});

type AntigravityMessage = z.infer<typeof messageSchema>;

export class AntigravityMessages {
    private before: ReadonlySet<string> = new Set();
    private due: readonly string[] = [];
    private messages: readonly AntigravityMessage[] = [];
    private readonly path: string;
    private steps: readonly ReadonlySet<string>[] = [];
    private turn = new Set<string>();

    constructor(
        agentDir: string,
        private readonly threadId: string,
        readonly processDir: string,
        private readonly log: (line: string) => void
    ) {
        this.path = join(agentDir, 'antigravity', 'messages.json');
        const stored = read(this.path);
        if (stored?.threadId === threadId) {
            this.due = stored.due;
            this.messages = stored.messages;
        }
    }

    get cut() {
        const cut = this.messages.filter(({ id }) => this.due.includes(id));
        return {
            earlier: texts(cut.filter(({ id }) => !this.turn.has(id))),
            ofTurn: texts(cut.filter(({ id }) => this.turn.has(id))),
        };
    }

    get ofTurn() {
        return texts(this.messages.filter(({ id }) => this.turn.has(id)));
    }

    beginTurn(prompt: string) {
        this.turn = new Set();
        this.messages = limited(this.messages, this.turn);
        const { earlier } = this.cut;
        this.due = [];
        this.add(prompt);
        this.steps = [this.ids()];
        return earlier;
    }

    add(text: string) {
        const id = crypto.randomUUID();
        this.turn.add(id);
        this.messages = limited([...this.messages, { id, text }], this.turn);
        this.save();
    }

    // WARNING: Antigravity ends the compaction itself as a step, so the last step ended after it began.
    stepped() {
        this.steps = [...this.steps, this.ids()].slice(-2);
    }

    compacting() {
        this.before = this.steps[0] ?? this.ids();
    }

    compactedInTurn() {
        return this.keptIn(sentSummary) ?? this.keptIn(loggedSummary);
    }

    compactedWhileIdle() {
        this.before = this.ids();
        this.keptIn(loggedSummary);
    }

    gaveBack() {
        this.due = [];
        this.save();
    }

    private ids() {
        return new Set(this.messages.map(({ id }) => id));
    }

    private keptIn(read: (processDir: string, threadId: string) => ReadSummary | null) {
        try {
            const found = read(this.processDir, this.threadId);
            if (found) {
                const heads = texts(this.messages.filter(({ id }) => this.before.has(id))).map(
                    head
                );
                const cut = this.messages.filter(({ id, text }) => {
                    const wasThere =
                        this.before.has(id) ||
                        (found.summary.includes(head(text)) && !heads.includes(head(text)));
                    return wasThere && !found.sent.includes(text.trim());
                });
                this.due = cut.map(({ id }) => id);
                this.save();
            }
            return found;
        } catch (error) {
            this.log(`Haus could not read what a Gemini summary kept: ${String(error)}`);
            return null;
        }
    }

    private save() {
        const { due, messages, path, threadId } = this;
        const next = `${path}.next`;
        mkdirSync(dirname(path), { mode: 0o700, recursive: true });
        writeFileSync(next, JSON.stringify({ due, messages, threadId }), { mode: 0o600 });
        renameSync(next, path);
    }
}

function texts(messages: readonly AntigravityMessage[]) {
    return messages.map(({ text }) => text);
}

function head(text: string) {
    return text.trim().slice(0, headCharacters);
}

function limited(messages: readonly AntigravityMessage[], turn: ReadonlySet<string>) {
    const earlier = messages.filter(({ id }) => !turn.has(id));
    let bytes = 0;
    const cut = earlier.findLastIndex(({ text }) => {
        bytes += Buffer.byteLength(text);
        return bytes > mostEarlierBytes;
    });
    return [
        ...earlier.slice(Math.min(cut + 1, earlier.length - 1)),
        ...messages.filter(({ id }) => turn.has(id)),
    ];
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
