import type { AgentTurnFailureCode } from '@haus/api';
import { failureFingerprint } from './failure-fingerprint.ts';
import { AgentSessionResumeRejectedError } from './harness/resume-rejection.ts';
import { RuntimeSessionFailureError } from './harness/runtime-session-failure.ts';
import { HarnessStartupTimeoutError } from './harness/start-gate.ts';
import { StoppedTurnTimeoutError } from './harness/stopped-turn.ts';

export type RuntimeFailureKind =
    | 'authentication'
    | 'configuration'
    | 'input'
    | 'rate-limit'
    | 'session-resume'
    | 'timeout'
    | 'transport'
    | 'unknown';

export interface RuntimeFailure {
    code: AgentTurnFailureCode;
    kind: RuntimeFailureKind;
}

export function classifyRuntimeFailureCause(error: unknown): RuntimeFailure {
    if (error instanceof AgentSessionResumeRejectedError) {
        return { code: 'session-resume-rejected', kind: 'session-resume' };
    }
    if (error instanceof HarnessStartupTimeoutError) {
        return { code: 'launch-failed', kind: 'timeout' };
    }
    if (error instanceof StoppedTurnTimeoutError) {
        return { code: 'turn-stalled', kind: 'timeout' };
    }
    if (error instanceof RuntimeSessionFailureError && error.category === 'access') {
        return { code: 'authentication-required', kind: 'authentication' };
    }
    const normalized = runtimeErrorText(error).toLowerCase();
    const failure = classifyRuntimeFailureText(normalized);
    if (
        compactionFailurePattern.test(normalized) &&
        (failure.code === 'provider-error' || failure.code === 'context-too-large')
    ) {
        return { code: 'compaction-failed', kind: 'input' };
    }
    return failure;
}

export interface RuntimeFailureFields {
    failureCode: AgentTurnFailureCode;
    failureFingerprint?: string;
    failureKind: RuntimeFailureKind;
}

export function runtimeFailureFields(
    error: unknown,
    failure: RuntimeFailure = classifyRuntimeFailureCause(error)
): RuntimeFailureFields {
    const fingerprint = failureFingerprint(runtimeErrorText(error));
    return {
        failureCode: failure.code,
        failureKind: failure.kind,
        ...(fingerprint ? { failureFingerprint: fingerprint } : {}),
    };
}

export function classifyRuntimeFailure(error: unknown): RuntimeFailureKind {
    return classifyRuntimeFailureCause(error).kind;
}

export function isContextWindowOverflow(error: unknown): boolean {
    return contextOverflowPattern.test(runtimeErrorText(error).toLowerCase());
}

export function isRetryableRuntimeFailure(kind: RuntimeFailureKind): boolean {
    return !['authentication', 'configuration', 'input'].includes(kind);
}

export function runtimeErrorText(error: unknown, depth = 0): string {
    if (depth > 4 || !error || typeof error !== 'object') {
        return typeof error === 'string' ? error : '';
    }
    const value = error as { name?: unknown; message?: unknown; cause?: unknown };
    return [
        typeof value.name === 'string' ? value.name : '',
        typeof value.message === 'string' ? value.message : '',
        runtimeErrorText(value.cause, depth + 1),
    ].join(' ');
}

const contextOverflowPattern =
    /context window|context.?length.?exceeded|maximum context length|prompt is too long/u;

const compactionFailurePattern =
    /compaction failed|failed to compact|error during compaction|compact task/u;

function classifyRuntimeFailureText(normalized: string): RuntimeFailure {
    if (
        /not logged in|sign.?in required|unauthorized|authentication|(?:invalid|incorrect) (?:api key|\w+ credentials)|invalid_api_key|oauth|\b401\b/u.test(
            normalized
        )
    ) {
        return { code: 'authentication-required', kind: 'authentication' };
    }
    if (
        /unknown model|model .*(not found|unsupported|invalid)|unsupported model|invalid model/u.test(
            normalized
        )
    ) {
        return { code: 'model-unavailable', kind: 'configuration' };
    }
    if (
        contextOverflowPattern.test(normalized) ||
        /too many tokens|input .*too large|payload too large|\b413\b/u.test(normalized)
    ) {
        return { code: 'context-too-large', kind: 'input' };
    }
    if (/rate.?limit|too many requests|quota|usage limit|at capacity|\b429\b/u.test(normalized)) {
        return { code: 'rate-limited', kind: 'rate-limit' };
    }
    if (/timed out|timeout/u.test(normalized)) {
        return { code: 'provider-unavailable', kind: 'timeout' };
    }
    if (
        /econn|websocket|connection (closed|failed|refused|reset)|network|fetch failed|overloaded|internal server error|bad gateway|service unavailable|\b(?:500|502|503|504|529)\b/u.test(
            normalized
        )
    ) {
        return { code: 'provider-unavailable', kind: 'transport' };
    }
    return { code: 'provider-error', kind: 'unknown' };
}
