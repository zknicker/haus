import { channelLifecycleInputSchema, channelLifecycleReceiptSchema } from '@haus/api';
import { unarchiveChannel } from '../../channels/archive-channel.ts';
import { memberChannelActor } from '../../channels/channel-actor.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { chatProcedure } from './procedure.ts';

export const unarchiveChannelProcedure = chatProcedure
    .input(channelLifecycleInputSchema)
    .output(channelLifecycleReceiptSchema)
    .mutation(async ({ ctx, input }) => {
        const actor = memberChannelActor(ctx.member);
        const { events } = await ctx.hausDb.transaction((tx) =>
            unarchiveChannel(tx, { ...input, actor })
        );
        publishRealtime(events);
        return { ...input, archivedAt: null };
    });
