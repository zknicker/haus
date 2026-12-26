import { channelCreateInputSchema, channelCreateResultSchema } from '@haus/api';
import { memberChannelActor } from '../../channels/channel-actor.ts';
import { createChannel } from '../../channels/create-channel.ts';
import { getChat } from '../../chats/get-chat.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { chatProcedure } from './procedure.ts';

export const createChannelProcedure = chatProcedure
    .input(channelCreateInputSchema)
    .output(channelCreateResultSchema)
    .mutation(async ({ ctx, input }) => {
        const actor = memberChannelActor(ctx.member);
        const result = await ctx.hausDb.transaction((tx) => createChannel(tx, { ...input, actor }));
        publishRealtime(result.events);
        const target = { chatId: result.chat.id, serverId: input.serverId };
        return {
            chat: await getChat(ctx.hausDb, ctx.member, target),
            created: result.created,
        };
    });
