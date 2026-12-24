import { taskCheckoutsInputSchema, taskCheckoutsViewSchema } from '@haus/api';
import { readTaskComputer } from '../../computers/task-computer.ts';
import { taskComputerProcedure } from '../task-computer-procedure.ts';

export const listTaskCheckoutsProcedure = taskComputerProcedure
    .input(taskCheckoutsInputSchema)
    .output(taskCheckoutsViewSchema)
    .query(async ({ ctx, input }) => {
        const {
            agentId,
            computerId,
            repo: startedOn,
        } = await readTaskComputer(ctx.hausDb, ctx.member, input);
        const reported =
            computerId && agentId
                ? ctx.computerConnections.taskCheckouts.of(computerId, agentId)
                : [];
        if (reported.length === 0) {
            return { checkouts: startedOn ? [{ branch: null, repo: startedOn }] : [] };
        }
        return {
            checkouts: reported
                .map(({ branch, repo }) => ({ branch, repo }))
                .sort((a, b) => Number(b.repo === startedOn) - Number(a.repo === startedOn)),
        };
    });
