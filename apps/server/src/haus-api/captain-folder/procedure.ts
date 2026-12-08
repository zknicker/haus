import { TRPCError } from '@trpc/server';
import { CaptainFolderNotFoundError } from '../../server-agents/captain-folders.ts';
import { memberProcedure } from '../server/procedure.ts';

export const captainFolderProcedure = memberProcedure.use(async ({ next }) => {
    const result = await next();

    if (result.ok) {
        return result;
    }

    const { cause } = result.error;

    if (cause instanceof CaptainFolderNotFoundError) {
        throw new TRPCError({ cause, code: 'NOT_FOUND', message: cause.message });
    }

    throw result.error;
});
