import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context';
import type { Message } from '@earendil-works/pi-ai';
import { createModels } from '@earendil-works/pi-ai/models';
import { createRegistry, Harness, LiveDoc } from '@earendil-works/pi-durable';
import type { CarriedHistory, HistoryEntry } from '../turn/carried-history.ts';
import { noAmbientAuth } from './pi-models.ts';
import { openPiStorage } from './pi-storage.ts';

const context = BACKGROUND_CONTEXT;

export async function readPiConversation(agentDir: string, nativeSessionId: string) {
    const storage = await openPiStorage(agentDir, { nativeSessionId, resume: true });
    const harness = await Harness.open(
        storage,
        {
            identity: { attribution: null },
            models: createModels({ authContext: noAmbientAuth }),
            registry: createRegistry(),
        },
        context
    );
    try {
        const root = await harness.root(context);
        if ((await harness.snapshot(LiveDoc, root.id, context))?.run) {
            await root.abort(context);
        }
        const { head, messages } = await root.context(context);
        const entries = historyOf(messages);
        const history: CarriedHistory = head
            ? { entries: entries.slice(1), summary: entries[0] ?? null }
            : { entries, summary: null };
        return history;
    } finally {
        await harness.close(context);
    }
}

function historyOf(messages: readonly Message[]) {
    const outputs = new Map(
        messages.flatMap((message) =>
            message.role === 'toolResult'
                ? [[message.toolCallId, written(message.content)] as const]
                : []
        )
    );
    return messages.flatMap((message) => {
        const entries: HistoryEntry[] = [];
        if (message.role === 'user') {
            entries.push({ kind: 'input', text: written(message.content) });
        }
        if (message.role === 'assistant') {
            for (const part of message.content) {
                if (part.type === 'text') {
                    entries.push({ kind: 'answer', text: part.text });
                }
                if (part.type === 'toolCall') {
                    entries.push({
                        input: part.arguments,
                        kind: 'tool',
                        name: part.name,
                        output: outputs.get(part.id) ?? 'No result: the turn was cut off here.',
                    });
                }
            }
        }
        return entries.filter((entry) => entry.kind === 'tool' || entry.text !== '');
    });
}

function written(content: string | readonly { readonly text?: string; readonly type: string }[]) {
    return typeof content === 'string'
        ? content
        : content.map((part) => (part.type === 'text' ? part.text : '[image]')).join('\n');
}
