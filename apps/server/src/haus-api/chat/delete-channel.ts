import { channelDeleteInputSchema, channelDeleteReceiptSchema } from '@haus/api';
import { deleteChannel } from '../../channels/delete-channel.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { chatProcedure } from './procedure.ts';

export const deleteChannelProcedure = chatProcedure
    .input(channelDeleteInputSchema)
    .output(channelDeleteReceiptSchema)
    .mutation(async ({ ctx, input }) => {
        const result = await deleteChannel(ctx.hausDb, ctx.attachmentRoot, ctx.member, input);
        publishRealtime(result.events);
        return result.receipt;
    });
