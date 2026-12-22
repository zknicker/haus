import { liveSetupInputSchema } from '@haus/api';
import { TRPCError } from '@trpc/server';
import { requireComputerSteward } from '../../computers/computer-steward.ts';
import { ComputerSetupDeniedError } from '../../computers/service.ts';
import { memberProcedure } from '../server/procedure.ts';

export const liveSetupProcedure = memberProcedure
    .input(liveSetupInputSchema)
    .mutation(async ({ ctx, input }) => {
        const computer = await requireComputerSteward(ctx.hausDb, ctx.member, input).catch(
            (cause: unknown) => {
                if (cause instanceof ComputerSetupDeniedError) {
                    throw new TRPCError({ cause, code: 'FORBIDDEN', message: cause.message });
                }
                throw cause;
            }
        );
        if (computer.attachedByUserId !== computer.stewardUserId) {
            throw new TRPCError({
                code: 'FORBIDDEN',
                message: 'Only the person who attached this Mac can set up Live.',
            });
        }
        if (!computer.computerUseEnabled || computer.operatingSystem?.toLowerCase() !== 'darwin') {
            throw new TRPCError({
                code: 'BAD_REQUEST',
                message: 'Turn on Computer use on this Mac first.',
            });
        }
        if (
            !ctx.computerConnections.send(computer.id, { type: 'live-setup', action: input.action })
        ) {
            throw new TRPCError({
                code: 'BAD_GATEWAY',
                message: 'The Mac is offline. Reconnect it and try again.',
            });
        }
        return { sent: true };
    });
