import { TRPCError } from '@trpc/server';
import {
    ChatAccessDeniedError,
    ChatArchivedError,
    ChatNotFoundError,
} from '../../chats/chat-access.ts';
import { TaskWorkspaceRefusalError } from '../../task-workspace/workspace-errors.ts';
import { TaskNotFoundError } from '../../tasks/task-errors.ts';
import { memberProcedure } from '../server/procedure.ts';

export const taskWorkspaceProcedure = memberProcedure.use(async ({ next }) => {
    const result = await next();
    if (result.ok) {
        return result;
    }
    throw toWorkspaceError(result.error.cause) ?? result.error;
});

function toWorkspaceError(cause: unknown) {
    if (cause instanceof TaskWorkspaceRefusalError) {
        return new TRPCError({ cause, code: cause.code, message: cause.message });
    }
    if (cause instanceof TaskNotFoundError || cause instanceof ChatNotFoundError) {
        return new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }
    if (cause instanceof ChatAccessDeniedError) {
        return new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }
    if (cause instanceof ChatArchivedError) {
        return new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }
    return null;
}
