import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context';
import type { Message } from '@earendil-works/pi-ai';
import { createModels } from '@earendil-works/pi-ai/models';
import { createRegistry, Harness, LiveDoc } from '@earendil-works/pi-durable';
import { textOf } from '../tools/tool-journal.ts';
import { noAmbientAuth } from './pi-models.ts';
import { openPiStorage } from './pi-storage.ts';

const context = BACKGROUND_CONTEXT;
const shortToolResult = 2000;
const longestTail = 500_000;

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
        const summary = head ? messages.slice(0, 1).flatMap(written) : [];
        const tail = fitted(messages.slice(head ? 1 : 0));
        return [...summary, tail].filter(Boolean).join('\n\n');
    } finally {
        await harness.close(context);
    }
}

function fitted(messages: readonly Message[]) {
    const parts = messages.map((message) => ({ message, text: written(message).join('\n\n') }));
    let over = parts.reduce((sum, { text }) => sum + text.length + 2, 0) - longestTail;
    for (const part of parts) {
        if (over > 0 && part.message.role === 'toolResult') {
            const text = shortened(part.text);
            over -= part.text.length - text.length;
            part.text = text;
        }
    }
    const tail = parts.flatMap(({ text }) => text || []).join('\n\n');
    return over > 0 ? `[Earlier messages left out]\n\n${tail.slice(-longestTail)}` : tail;
}

function shortened(text: string) {
    return text.length > shortToolResult ? `${text.slice(0, shortToolResult)}…` : text;
}

function written(message: Message) {
    switch (message.role) {
        case 'user':
            return labelled('Input', textOf(message.content));
        case 'assistant':
            return message.content.flatMap((part) => {
                switch (part.type) {
                    case 'text':
                        return labelled('You wrote', part.text);
                    case 'toolCall':
                        return labelled(`You called ${part.name}`, JSON.stringify(part.arguments));
                    default:
                        return [];
                }
            });
        case 'toolResult':
            return labelled(`${message.toolName} returned`, textOf(message.content));
        default:
            return [];
    }
}

function labelled(label: string, text: string) {
    return text ? [`[${label}] ${text}`] : [];
}
