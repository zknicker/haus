import { BACKGROUND_CONTEXT } from '@earendil-works/chord/context';
import type { Message } from '@earendil-works/pi-ai';
import { createModels } from '@earendil-works/pi-ai/models';
import { createRegistry, Harness, LiveDoc } from '@earendil-works/pi-durable';
import { textOf } from '../tools/tool-journal.ts';
import { noAmbientAuth } from './pi-models.ts';
import { openPiStorage } from './pi-storage.ts';

const context = BACKGROUND_CONTEXT;
const longestToolResult = 2000;
const longestTail = 160_000;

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
        const said = messages.flatMap(written);
        const summary = head ? said.slice(0, 1) : [];
        const tail = said.slice(summary.length).join('\n\n');
        return [
            ...summary,
            tail.length > longestTail
                ? `[Earlier messages left out]\n\n${tail.slice(-longestTail)}`
                : tail,
        ]
            .filter(Boolean)
            .join('\n\n');
    } finally {
        await harness.close(context);
    }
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
        case 'toolResult': {
            const text = textOf(message.content);
            return labelled(
                `${message.toolName} returned`,
                text.length > longestToolResult ? `${text.slice(0, longestToolResult)}…` : text
            );
        }
        default:
            return [];
    }
}

function labelled(label: string, text: string) {
    return text ? [`[${label}] ${text}`] : [];
}
