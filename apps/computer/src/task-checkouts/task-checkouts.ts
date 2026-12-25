import { type ReportedCheckout, reportedCheckoutSchema, type TaskCheckoutsReport } from '@haus/api';
import { listAgentWorktrees } from '../repos/agent-worktrees.ts';
import { readHead } from '../repos/worktree-marker.ts';
import { serialized } from '../serialized.ts';

export function createTaskCheckouts(input: {
    send: (frame: TaskCheckoutsReport) => boolean;
    worktreesRoot: string;
}) {
    let reported: readonly ReportedCheckout[] | null = null;

    return {
        connected: () => {
            if (reported) {
                input.send({ checkouts: [...reported], type: 'task-checkouts' });
            }
        },
        look: () =>
            serialized(`task-checkouts:${input.worktreesRoot}`, async () => {
                const checkouts = await readCheckouts(input.worktreesRoot);
                if (
                    JSON.stringify(checkouts) !== JSON.stringify(reported) &&
                    input.send({ checkouts, type: 'task-checkouts' })
                ) {
                    reported = checkouts;
                }
            }),
    };
}

async function readCheckouts(worktreesRoot: string) {
    const checkouts = await Promise.all(
        (await listAgentWorktrees(worktreesRoot)).map(async ({ id, path, repository }) => {
            const head = await readHead(path);
            return head
                ? reportedCheckoutSchema.safeParse({
                      agentId: id,
                      branch: head.branch,
                      repo: repository,
                  }).data
                : undefined;
        })
    );
    return checkouts.filter((checkout) => checkout !== undefined);
}
