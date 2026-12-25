import * as z from 'zod';
import { RuntimeResumeRejectedError } from '../turn/resume-rejected.ts';
import type { TurnEvent } from '../turn/turn-event.ts';
import { type FailureFields, ProviderFailureError } from '../turn/turn-failure.ts';
import type { CodexError } from './codex-messages.ts';

const compacting = 'Error running remote compact task';
const refusedHistory = 'invalid_encrypted_content';

export const outageBoundMs = 3 * 60_000;
export const compactionOutageBoundMs = 10 * 60_000;

const planWithoutCodex = 'To use Codex with your ChatGPT plan';
const brokenOff = 'stream disconnected';
const refusedByNetwork = 'status 403 Forbidden: Unknown error';

const waits = failure('rate-limited', 'rate-limit');
const unreachable = failure('provider-unavailable', 'transport');

const named: Readonly<Record<string, FailureFields>> = {
    contextWindowExceeded: failure('context-too-large', 'input'),
    flexUnavailable: waits,
    internalServerError: unreachable,
    modelNotFound: failure('model-unavailable', 'configuration'),
    policyCapacityUnavailable: waits,
    rateLimitExceeded: waits,
    serverOverloaded: waits,
    usageLimitExceeded: waits,
};

const failedStatus = z.record(z.string(), z.object({ httpStatusCode: z.number().nullable() }));

export class CodexFailures {
    private outage: ReturnType<typeof setTimeout> | undefined;
    private retried: unknown = null;

    constructor(
        private readonly giveUp: (failed: TurnEvent) => void,
        private readonly otherAccount: string | null
    ) {}

    retrying(error: CodexError, isCompacting: boolean) {
        this.retried = error.codexErrorInfo;
        this.outage ??= setTimeout(
            () => this.giveUp(this.of(error, null)),
            isCompacting ? compactionOutageBoundMs : outageBoundMs
        );
    }

    recovered() {
        clearTimeout(this.outage);
        this.outage = undefined;
        this.retried = null;
    }

    of(error: CodexError, lostSignIn: string | null) {
        const message = textOf(error);
        const info =
            error.codexErrorInfo === 'other' &&
            message.startsWith(brokenOff) &&
            this.retried !== null
                ? this.retried
                : error.codexErrorInfo;
        const fields = message.startsWith(planWithoutCodex)
            ? undefined
            : fieldsOf(info, message.startsWith(compacting));
        const text = `The Codex turn failed: ${message}`;
        if (message.includes(refusedHistory) && !this.otherAccount) {
            const refused: TurnEvent = {
                error: new RuntimeResumeRejectedError('codex-app-server', 'invalid-state', text),
                type: 'error',
            };
            return refused;
        }
        const otherAccount = message.includes(refusedHistory) ? this.otherAccount : null;
        const event: TurnEvent =
            otherAccount || lostSignIn || refusesAccess({ ...error, codexErrorInfo: info })
                ? {
                      category: otherAccount ? 'account' : 'access',
                      severity: 'error',
                      title: otherAccount ?? lostSignIn ?? message,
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

function textOf({ additionalDetails, message }: CodexError) {
    return additionalDetails ?? message;
}

export function refusesAccess(error: CodexError) {
    const status = statusOf(error.codexErrorInfo);
    return (
        error.codexErrorInfo === 'unauthorized' ||
        status === 401 ||
        (status === 403 && !textOf(error).includes(refusedByNetwork))
    );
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
    return status === null || status === 403 || (status !== undefined && status >= 500)
        ? unreachable
        : undefined;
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
