import { channelAddMembersInputSchema, channelMutationResultSchema } from '@haus/api';
import { addChannelMembers } from '../../channels/add-channel-members.ts';
import { memberChannelActor } from '../../channels/channel-actor.ts';
import { getChat } from '../../chats/get-chat.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { chatProcedure } from './procedure.ts';

export const addChannelMembersProcedure = chatProcedure
    .input(channelAddMembersInputSchema)
    .output(channelMutationResultSchema)
    .mutation(async ({ ctx, input }) => {
        const actor = memberChannelActor(ctx.member);
        const { events } = await ctx.hausDb.transaction((tx) =>
            addChannelMembers(tx, { ...input, actor })
        );
        publishRealtime(events);
        return { chat: await getChat(ctx.hausDb, ctx.member, input) };
    });
