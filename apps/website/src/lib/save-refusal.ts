import { TRPCClientError } from '@trpc/client';

const unreachableMessage = 'Could not reach the Server.';

export function saveRefusal(error: Error) {
    return isUnanswered(error) ? new Error(unreachableMessage, { cause: error }) : error;
}

function isUnanswered(error: Error) {
    return (
        error instanceof TRPCClientError &&
        (error.cause instanceof TypeError || error.cause instanceof SyntaxError)
    );
}
