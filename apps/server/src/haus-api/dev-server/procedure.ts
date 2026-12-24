import { TRPCError } from '@trpc/server';
import {
    ChatAccessDeniedError,
    ChatArchivedError,
    ChatNotFoundError,
} from '../../chats/chat-access.ts';
import { DevServerStopError } from '../../dev-servers/stop-dev-server.ts';
import { TaskNotFoundError } from '../../tasks/task-errors.ts';
import { memberProcedure } from '../server/procedure.ts';

export const devServerProcedure = memberProcedure.use(async ({ next }) => {
    const result = await next();
    if (result.ok) {
        return result;
    }
    const { cause } = result.error;
    const code = codeOf(cause);
    throw code && cause instanceof Error
        ? new TRPCError({ cause, code, message: cause.message })
        : result.error;
});

function codeOf(cause: unknown) {
    if (cause instanceof TaskNotFoundError || cause instanceof ChatNotFoundError) {
        return 'NOT_FOUND';
    }
    if (cause instanceof ChatAccessDeniedError) {
        return 'FORBIDDEN';
    }
    return cause instanceof ChatArchivedError || cause instanceof DevServerStopError
        ? 'CONFLICT'
        : null;
}
