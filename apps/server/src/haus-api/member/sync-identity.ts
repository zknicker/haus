import { syncHumanIdentityInputSchema } from '@haus/api';
import { syncHumanIdentity } from '../../servers/human-profile.ts';
import { serverMemberProcedure } from './procedure.ts';
import { announceHumanProfileChange } from './profile-signals.ts';

export const syncHumanIdentityProcedure = serverMemberProcedure
    .input(syncHumanIdentityInputSchema)
    .mutation(async ({ ctx, input }) => {
        if (await syncHumanIdentity(ctx.hausDb, ctx.member, input)) {
            await announceHumanProfileChange(ctx.hausDb, ctx.member);
        }
    });
