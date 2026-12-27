import type { RunnerModelConnection } from '@haus/api';
import type { TurnEvent } from '../turn/turn-event.ts';
import {
    type FailureFields,
    ProviderFailureError,
    SessionFailureError,
} from '../turn/turn-failure.ts';
import { AcpError } from './acp-client.ts';
import { antigravityRefusal } from './antigravity-account.ts';

const reported = /^\n⚠ ([^]*)\n$/u;
const signInNeeded = -32_000;

const refusesAccess =
    /\bError 40[13]\b|UNAUTHENTICATED|PERMISSION_DENIED|API_KEY_INVALID|API key not valid|authentication required/iu;

const known: readonly (readonly [RegExp, FailureFields])[] = [
    [
        /\bError 429\b|RESOURCE_EXHAUSTED|quota|exhausted your capacity/iu,
        { failureCode: 'rate-limited', failureKind: 'rate-limit' },
    ],
    [
        /exceeds the maximum number of tokens|context window/iu,
        { failureCode: 'context-too-large', failureKind: 'input' },
    ],
    [
        /\bError 404\b|Unknown model/iu,
        { failureCode: 'model-unavailable', failureKind: 'configuration' },
    ],
    [
        /\bError 5\d\d\b|UNAVAILABLE|DEADLINE_EXCEEDED|connection (?:refused|reset)|no such host/iu,
        { failureCode: 'provider-unavailable', failureKind: 'transport' },
    ],
    [/context summarization/iu, { failureCode: 'compaction-failed', failureKind: 'input' }],
];

export function reportedFailure(text: string) {
    return reported.exec(text)?.[1] ?? null;
}

export function antigravityFailure(message: string, connection: RunnerModelConnection) {
    if (refusesAccess.test(message)) {
        return antigravityRefusal(connection);
    }
    const failed: TurnEvent = {
        error: providerFailure(`The Gemini turn failed: ${message}`),
        type: 'error',
    };
    return failed;
}

export function openingFailure(error: unknown, connection: RunnerModelConnection) {
    if (!(error instanceof AcpError)) {
        return error;
    }
    return error.code === signInNeeded
        ? new SessionFailureError(antigravityRefusal(connection))
        : providerFailure(`Gemini could not start: ${error.message}`);
}

function providerFailure(text: string) {
    const fields = known.find(([pattern]) => pattern.test(text))?.[1] ?? {
        failureCode: 'provider-error',
        failureKind: 'unknown',
    };
    return new ProviderFailureError(text, fields);
}

export function refusedTool(name: string) {
    return new ProviderFailureError(`Gemini asked for ${name}, a tool Haus does not allow.`, {
        failureCode: 'provider-error',
        failureKind: 'unknown',
    });
}
