import type { UsageErrorCode } from '@haus/api';

export interface UsageFailure {
    code: UsageErrorCode;
    errorClass: string;
    provider: string;
}

export type UsageFailureLog = (failure: UsageFailure) => void;

export function usageFailure(
    provider: string,
    cause: unknown,
    message: string,
    log: UsageFailureLog
) {
    const code = usageErrorCode(cause);
    log({ code, errorClass: errorClassOf(cause), provider });
    return { code, message, name: 'UsageError' } satisfies {
        code: UsageErrorCode;
        message: string;
        name: string;
    };
}

export function reportUsageFailure(failure: UsageFailure) {
    console.warn(
        `usage.provider.read_failed provider=${failure.provider} error=${failure.errorClass} code=${failure.code}`
    );
}

export function reportUsageRecovery(provider: string) {
    console.info(`usage.provider.read_recovered provider=${provider}`);
}

export interface UsageFailureReporter {
    log: UsageFailureLog;
    settle: () => void;
}

export function createUsageFailureReporter(
    options: { log?: UsageFailureLog; logRecovery?: (provider: string) => void } = {}
) {
    const log = options.log ?? reportUsageFailure;
    const logRecovery = options.logRecovery ?? reportUsageRecovery;
    const reported = new Map<string, UsageErrorCode>();
    let pass = new Set<string>();

    return {
        log: (failure) => {
            pass.add(failure.provider);
            if (reported.get(failure.provider) === failure.code) {
                return;
            }
            reported.set(failure.provider, failure.code);
            log(failure);
        },
        settle: () => {
            for (const provider of [...reported.keys()]) {
                if (!pass.has(provider)) {
                    reported.delete(provider);
                    logRecovery(provider);
                }
            }
            pass = new Set();
        },
    } satisfies UsageFailureReporter;
}

function usageErrorCode(cause: unknown) {
    const errorClass = errorClassOf(cause);
    if (errorClass.includes('Auth')) {
        return 'auth' satisfies UsageErrorCode;
    }
    if (errorClass.includes('Parse') || errorClass === 'ZodError') {
        return 'parse' satisfies UsageErrorCode;
    }
    if (errorClass.includes('Request') || cause instanceof TypeError) {
        return 'request' satisfies UsageErrorCode;
    }
    return messageUsageErrorCode(cause instanceof Error ? cause.message : '');
}

function messageUsageErrorCode(message: string) {
    if (
        /\b(auth|authentication|credential|login|signed out)\b/i.test(message) ||
        message.includes('rejected the Computer management key')
    ) {
        return 'auth' satisfies UsageErrorCode;
    }
    return (
        message.includes('HTTP') || message.includes('status') ? 'request' : 'unknown'
    ) satisfies UsageErrorCode;
}

function errorClassOf(cause: unknown) {
    return cause instanceof Error ? cause.name : typeof cause;
}
