import * as z from 'zod';
import { RuntimeResumeRejectedError } from '../turn/resume-rejected.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { type FailureFields, ProviderFailureError } from '../turn/turn-failure.ts';
import type { CodexError } from './codex-messages.ts';

const compacting = 'Error running remote compact task';
const refusedHistory = 'invalid_encrypted_content';

export const outageBoundMs = 3 * 60_000;

const waits = failure('rate-limited', 'rate-limit');
const unreachable = failure('provider-unavailable', 'transport');

const named: Readonly<Record<string, FailureFields>> = {
    apiKeySpendLimitExceeded: waits,
    contextWindowExceeded: failure('context-too-large', 'input'),
    flexUnavailable: waits,
    gatewaySpendLimitExceeded: waits,
    internalServerError: unreachable,
    modelNotFound: failure('model-unavailable', 'configuration'),
    organizationSpendLimitExceeded: waits,
    policyCapacityUnavailable: waits,
    projectSpendLimitExceeded: waits,
    rateLimitExceeded: waits,
    serverOverloaded: waits,
    usageLimitExceeded: waits,
};

const failedStatus = z.record(z.string(), z.object({ httpStatusCode: z.number().nullable() }));

export class CodexFailures {
    private outage: ReturnType<typeof setTimeout> | undefined;
    private retried: unknown = null;

    constructor(private readonly giveUp: (failed: TurnEvent) => void) {}

    retrying(error: CodexError) {
        this.retried = error.codexErrorInfo;
        this.outage ??= setTimeout(() => this.giveUp(this.of(error, null)), outageBoundMs);
    }

    recovered() {
        clearTimeout(this.outage);
        this.outage = undefined;
        this.retried = null;
    }

    of(error: CodexError, lostSignIn: string | null) {
        const message = error.additionalDetails ?? error.message;
        const info =
            error.codexErrorInfo === 'other' && this.retried !== null
                ? this.retried
                : error.codexErrorInfo;
        const fields = fieldsOf(info, message.startsWith(compacting));
        const text = `The Codex turn failed: ${message}`;
        if (message.includes(refusedHistory)) {
            const refused: TurnEvent = {
                error: new RuntimeResumeRejectedError('codex-app-server', 'invalid-state', text),
                type: 'error',
            };
            return refused;
        }
        const event: TurnEvent =
            lostSignIn || refusesAccess(info)
                ? {
                      category: 'access',
                      severity: 'error',
                      title: lostSignIn ?? message,
                      type: 'session-failure',
                  }
                : {
                      error: fields ? new ProviderFailureError(text, fields) : new Error(text),
                      type: 'error',
                  };
        return event;
    }
}

export function outgrewContext({ codexErrorInfo, message }: CodexError) {
    return codexErrorInfo === 'contextWindowExceeded' && !message.startsWith(compacting);
}

export function refusesAccess(info: unknown) {
    const status = statusOf(info);
    return info === 'unauthorized' || status === 401 || status === 403;
}

function fieldsOf(info: unknown, isCompacting: boolean) {
    const fields = typeof info === 'string' ? named[info] : fieldsOfStatus(statusOf(info));
    return isCompacting && (!fields || fields.failureKind === 'input')
        ? failure('compaction-failed', 'input')
        : fields;
}

function fieldsOfStatus(status: number | null | undefined) {
    if (status === 429) {
        return waits;
    }
    return status === null || (status !== undefined && status >= 500) ? unreachable : undefined;
}

function statusOf(info: unknown) {
    const [failed] = Object.values(failedStatus.safeParse(info).data ?? {});
    return failed?.httpStatusCode;
}

function failure(
    failureCode: FailureFields['failureCode'],
    failureKind: FailureFields['failureKind']
) {
    const fields: FailureFields = { failureCode, failureKind };
    return fields;
}
