import { channelMutationResultSchema, channelRenameInputSchema } from '@haus/api';
import { memberChannelActor } from '../../channels/channel-actor.ts';
import { renameChannel } from '../../channels/rename-channel.ts';
import { getChat } from '../../chats/get-chat.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { chatProcedure } from './procedure.ts';

export const renameChannelProcedure = chatProcedure
    .input(channelRenameInputSchema)
    .output(channelMutationResultSchema)
    .mutation(async ({ ctx, input }) => {
        const actor = memberChannelActor(ctx.member);
        const { events } = await ctx.hausDb.transaction((tx) =>
            renameChannel(tx, { ...input, actor })
        );
        publishRealtime(events);
        return { chat: await getChat(ctx.hausDb, ctx.member, input) };
    });
