import * as z from 'zod';
import type { TurnEvent } from '../turn/turn-event.ts';
import { type FailureFields, ProviderFailureError } from '../turn/turn-failure.ts';
import type { CodexError } from './codex-messages.ts';

const compacting = 'Error running remote compact task';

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
    private retried: unknown = null;

    retrying({ codexErrorInfo }: CodexError) {
        this.retried = codexErrorInfo;
    }

    recovered() {
        this.retried = null;
    }

    of(error: CodexError, lostSignIn: string | null) {
        const { message } = error;
        const info =
            error.codexErrorInfo === 'other' && this.retried !== null
                ? this.retried
                : error.codexErrorInfo;
        const fields = fieldsOf(info, message.startsWith(compacting));
        const text = `The Codex turn failed: ${message}`;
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
