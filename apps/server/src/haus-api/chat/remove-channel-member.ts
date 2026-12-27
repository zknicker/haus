import { channelMutationResultSchema, channelRemoveMemberInputSchema } from '@haus/api';
import { memberChannelActor } from '../../channels/channel-actor.ts';
import { removeChannelMember } from '../../channels/remove-channel-member.ts';
import { getChat } from '../../chats/get-chat.ts';
import { publishRealtime } from '../../realtime/topic.ts';
import { chatProcedure } from './procedure.ts';

export const removeChannelMemberProcedure = chatProcedure
    .input(channelRemoveMemberInputSchema)
    .output(channelMutationResultSchema)
    .mutation(async ({ ctx, input }) => {
        const actor = memberChannelActor(ctx.member);
        const { events } = await ctx.hausDb.transaction((tx) =>
            removeChannelMember(tx, { ...input, actor })
        );
        publishRealtime(events);
        return { chat: await getChat(ctx.hausDb, ctx.member, input) };
    });
