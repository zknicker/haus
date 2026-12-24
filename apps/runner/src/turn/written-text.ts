import { formatTaskTarget, type RunnerSessionPolicy } from '@haus/api';
import type { RunTools } from '../run-context.ts';
import type { HarnessId } from './runtime-driver.ts';
import type { TurnEvent } from './turn-event.ts';

export function postsOwnText(harness: HarnessId, policy: RunnerSessionPolicy | null) {
    return harness === 'claude-agent-sdk' && Boolean(policy?.task);
}

export function postedTurn(
    events: AsyncIterable<TurnEvent>,
    run: { readonly signal: AbortSignal; readonly tools: Pick<RunTools, 'postText'> },
    harness: HarnessId,
    policy: RunnerSessionPolicy | null
) {
    const task = policy?.task;
    if (!(task && postsOwnText(harness, policy))) {
        return events;
    }
    const target = formatTaskTarget(task.shortId);
    return postWrittenText(events, (textId, text) =>
        run.tools.postText(textId, { target, text }, run.signal)
    );
}

export async function* postWrittenText(
    events: AsyncIterable<TurnEvent>,
    post: (textId: string, text: string) => Promise<void>
) {
    const open = new Map<string, string>();
    for await (const event of events) {
        if (event.type === 'text-delta') {
            open.set(event.id, `${open.get(event.id) ?? ''}${event.text}`);
        }
        if (event.type === 'text-end') {
            const text = open.get(event.id)?.trim();
            open.delete(event.id);
            const failure = text ? await failureOf(post(event.id, text)) : null;
            if (failure) {
                yield failure;
            }
        }
        yield event;
    }
}

async function failureOf(posting: Promise<void>) {
    try {
        await posting;
        return null;
    } catch (error) {
        const failure: TurnEvent = { error, type: 'error' };
        return failure;
    }
}
