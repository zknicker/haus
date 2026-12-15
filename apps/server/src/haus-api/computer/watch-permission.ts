import { computerPermissionWatchInputSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { z } from 'zod';
import { requireComputerSteward } from '../../computers/computer-steward.ts';
import { ComputerSetupDeniedError } from '../../computers/service.ts';
import { memberProcedure } from '../server/procedure.ts';

export const watchPermissionProcedure = memberProcedure
    .input(computerPermissionWatchInputSchema)
    .output(z.object({ sent: z.boolean() }).strict())
    .mutation(async ({ ctx, input }) => {
        try {
            const computer = await requireComputerSteward(ctx.hausDb, ctx.member, input);
            return {
                sent:
                    computer.computerUseEnabled &&
                    ctx.computerConnections.send(computer.id, {
                        type: 'watch-permission',
                        permission: input.permission,
                    }),
            };
        } catch (cause) {
            if (cause instanceof ComputerSetupDeniedError) {
                throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
            }
            throw cause;
        }
    });
