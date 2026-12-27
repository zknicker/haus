import { channelLifecycleInputSchema, channelLifecycleReceiptSchema } from '@haus/api';
import { archiveChannel } from '../../channels/archive-channel.ts';
import { memberChannelActor } from '../../channels/channel-actor.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { chatProcedure } from './procedure.ts';

export const archiveChannelProcedure = chatProcedure
    .input(channelLifecycleInputSchema)
    .output(channelLifecycleReceiptSchema)
    .mutation(async ({ ctx, input }) => {
        const actor = memberChannelActor(ctx.member);
        const { chat, events } = await ctx.hausDb.transaction((tx) =>
            archiveChannel(tx, { ...input, actor })
        );
        publishRealtime(events);
        return { ...input, archivedAt: chat.archivedAt?.toISOString() ?? null };
    });
