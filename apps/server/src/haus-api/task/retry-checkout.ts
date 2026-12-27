import { taskMutationResultSchema, taskRetryCheckoutInputSchema } from '@haus/api';
import { agentUpdatedTopic, taskCheckoutsChangedTopic } from '../../realtime/topics.ts';
import { memberTaskActor } from '../../tasks/task-actor.ts';
import { retryTaskCheckout } from '../../tasks/task-checkout-retry.ts';
import { commitTaskWrite, taskProcedure } from './procedure.ts';

export const retryTaskCheckoutProcedure = taskProcedure
    .input(taskRetryCheckoutInputSchema)
    .output(taskMutationResultSchema)
    .mutation(async ({ ctx, input }) => {
        const { agentId, result } = await retryTaskCheckout(
            ctx.hausDb,
            memberTaskActor(ctx.member),
            input
        );
        const { serverId } = input;
        await ctx.agentDelivery.start({ agentId, serverId });
        agentUpdatedTopic.announce({ agentId, serverId });
        taskCheckoutsChangedTopic.announce({ serverId, taskId: input.taskId });
        return await commitTaskWrite(ctx, result);
    });
