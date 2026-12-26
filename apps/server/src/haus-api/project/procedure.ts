import { TRPCError } from '@trpc/server';
import { ComputerSetupDeniedError } from '../../computers/service.ts';
import {
    ProjectArchivedError,
    ProjectLifecycleDeniedError,
    ProjectNotFoundError,
    ProjectRefusalError,
} from '../../projects/project-errors.ts';
import { McpDeniedError } from '../../server-mcp/errors.ts';
import { McpGrantProjectArchivedError, McpGrantScopeError } from '../../server-mcp/grant-errors.ts';
import { memberProcedure } from '../server/procedure.ts';

export const projectProcedure = memberProcedure.use(async ({ next }) => {
    const result = await next();
    if (result.ok) {
        return result;
    }
    const { cause } = result.error;
    if (cause instanceof ProjectRefusalError || cause instanceof ProjectArchivedError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }
    if (cause instanceof ComputerSetupDeniedError || cause instanceof ProjectLifecycleDeniedError) {
        throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }
    if (cause instanceof ProjectNotFoundError || cause instanceof McpGrantScopeError) {
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }
    if (cause instanceof McpGrantProjectArchivedError) {
        throw new TRPCError({ cause, code: 'CONFLICT', message: cause.message });
    }
    if (cause instanceof McpDeniedError) {
        throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
    }
    throw result.error;
});
