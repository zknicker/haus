import { readdirSync, readFileSync } from 'node:fs';
import type { InvocationOutcome } from '@haus/api';
import type { TurnSink } from './claude-connection.ts';
import { parseClaudeMessage } from './claude-messages.ts';
import { ClaudeNormalizer } from './claude-normalizer.ts';
import type { ClaudeTurnPort } from './claude-turn.ts';

const fixturesDir = new URL('./fixtures/', import.meta.url);

export const claudeFixtureNames = readdirSync(fixturesDir)
    .filter((file) => file.endsWith('.jsonl'))
    .map((file) => file.slice(0, -'.jsonl'.length));

export function claudeFixture(name: string) {
    return readFileSync(new URL(`${name}.jsonl`, fixturesDir), 'utf8')
        .split('\n')
        .filter(Boolean)
        .flatMap((line) => sdkMessagesOf(JSON.parse(line)));
}

export function claudeNormalizer(invocations: [string, InvocationOutcome][] = []) {
    let next = 0;
    return new ClaudeNormalizer({
        invocations: new Map(invocations),
        newId: () => `block-${++next}`,
        now: () => Date.parse('2026-11-19T12:00:00Z'),
    });
}

export function claudeReplay(
    messages: readonly unknown[],
    options: { invocations?: [string, InvocationOutcome][] } = {}
) {
    const recordedCommands = [
        ...new Set(
            messages.flatMap((message) => {
                const parsed = parseClaudeMessage(message).message;
                return parsed.kind === 'lifecycle' ? [parsed.message.command_uuid] : [];
            })
        ),
    ];
    const liveIds = new Map<string, string>();
    const sent: { readonly priority?: 'next'; readonly text: string; readonly uuid: string }[] = [];
    let sink: TurnSink | null = null;
    let stillQueued: readonly string[] = [];
    let onSend: (index: number) => void = () => undefined;
    const emit = (index: number) => {
        let line = JSON.stringify(messages[index]);
        for (const [recorded, live] of liveIds) {
            line = line.replaceAll(recorded, live);
        }
        const parsed = parseClaudeMessage(JSON.parse(line));
        if (sink?.accepting) {
            if (parsed.message.kind === 'lifecycle') {
                sink.onLifecycle(parsed.message.message);
            }
            sink.onMessage(parsed);
        }
    };
    const port: ClaudeTurnPort = {
        attach(next) {
            sink = next;
            return () => {
                if (sink === next) {
                    sink = null;
                }
            };
        },
        close: () => undefined,
        interrupt: () => Promise.resolve([...stillQueued]),
        normalizer: claudeNormalizer(options.invocations),
        sendUser(text, { priority, uuid }) {
            const recorded = recordedCommands[sent.length];
            if (recorded) {
                liveIds.set(recorded, uuid);
            }
            sent.push({ ...(priority ? { priority } : {}), text, uuid });
            onSend(sent.length - 1);
        },
    };
    return {
        lines: messages.length,
        onSend(callback: (index: number) => void) {
            onSend = callback;
        },
        play(indices: Iterable<number>) {
            for (const index of indices) {
                emit(index);
            }
        },
        port,
        sent,
        stillQueue(uuids: readonly string[]) {
            stillQueued = uuids;
        },
    };
}

export function lines(from: number, to: number) {
    return Array.from({ length: to - from }, (_, offset) => from + offset);
}

function sdkMessagesOf(record: unknown) {
    if (isStdioRecord(record)) {
        return record.stream === 'stdout' ? [JSON.parse(record.line) as unknown] : [];
    }
    return [record];
}

function isStdioRecord(record: unknown): record is { line: string; stream: string } {
    return (
        typeof record === 'object' &&
        record !== null &&
        'stream' in record &&
        'line' in record &&
        typeof record.line === 'string'
    );
}
