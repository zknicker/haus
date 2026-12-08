import type { TRPCError } from '@trpc/server';

export const unexpectedErrorMessage = 'Something went wrong on the Haus server. Try again.';

export function isUnexpectedError(error: TRPCError) {
    return (
        error.code === 'INTERNAL_SERVER_ERROR' &&
        error.cause !== undefined &&
        error.stack === error.cause.stack
    );
}

export function unexpectedErrorDetail(error: TRPCError) {
    let current: unknown = error.cause;

    while (current instanceof Error && current.cause instanceof Error) {
        current = current.cause;
    }

    return current instanceof Error ? current.message : String(current);
}

export function reportHttpProcedureError({
    error,
    path,
    type,
}: {
    error: TRPCError;
    path: string | undefined;
    type: string;
}) {
    if (!isUnexpectedError(error)) {
        return;
    }

    console.error('[haus] App HTTP procedure failed', {
        at: new Date().toISOString(),
        code: error.code,
        detail: unexpectedErrorDetail(error),
        errorClass: error.cause?.name ?? 'unknown',
        path: path ?? 'unknown',
        type,
    });
}
