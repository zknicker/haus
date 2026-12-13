import {
    decodeRoutingDecision,
    type MessageRouter,
    routingModel,
    routingQuestions,
} from './jev.ts';
import { decodeMentionScopeDecision, mentionScopeRequest } from './mention-scope.ts';

export function createJevRouter(
    apiKey: string,
    request: (url: string, init: RequestInit) => Promise<Response> = fetch
) {
    async function ask<T>(body: unknown, decode: (value: unknown) => T) {
        const signal = AbortSignal.timeout(1500);
        try {
            const response = await request('https://api.typesafe.ai/v1/systemone', {
                method: 'POST',
                headers: {
                    Authorization: `Bearer ${apiKey}`,
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(body),
                signal,
            });
            if (!response.ok) {
                return { kind: 'broadcast', reason: 'failure' } satisfies
                    | T
                    | { kind: 'broadcast'; reason: 'failure' | 'timeout' };
            }
            return decode(await response.json());
        } catch {
            return { kind: 'broadcast', reason: signal.aborted ? 'timeout' : 'failure' } satisfies
                | T
                | { kind: 'broadcast'; reason: 'failure' | 'timeout' };
        }
    }
    return {
        judge: (state) =>
            ask({ model: routingModel, state, questions: routingQuestions(state) }, (value) =>
                decodeRoutingDecision(value, state.eligibleAgentIds)
            ),
        judgeMentionScope: (state) => ask(mentionScopeRequest(state), decodeMentionScopeDecision),
    } satisfies MessageRouter;
}
