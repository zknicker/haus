import { basename, dirname } from 'node:path';
import type { RepoCheckoutFound } from '@haus/api';
import type { CheckoutSetups } from '../checkout-setup/checkout-setups.ts';
import { agentCheckoutText, checkoutAgentWorktree } from '../repos/agent-worktrees.ts';
import { planCheckout } from '../repos/checkout-plan.ts';
import { RepoCheckoutError } from '../repos/git.ts';
import { githubAppGit } from '../repos/github-git.ts';
import { reposRoot } from '../repos/layout.ts';
import { cloneRepo } from '../repos/repo-clones.ts';
import {
    type OperationResult,
    type OperationRunner,
    stoppedOutcome,
    textResult,
} from './operation.ts';

const replyMarginMs = 5000;

function isSameRepo(left: string | null, right: string) {
    return left?.toLowerCase() === right.toLowerCase();
}

export function createRepoCheckoutRunner(
    agentsRoot: string,
    setups: Pick<CheckoutSetups, 'setUp'>
) {
    const serverRoot = dirname(agentsRoot);
    const scope = { dataRoot: dirname(dirname(serverRoot)), serverId: basename(serverRoot) };
    const runner: OperationRunner<'repo-checkout'> = async (operation, context) => {
        const startedAt = Date.now();
        const plan = planCheckout({
            defaultReposFolder: reposRoot(scope.dataRoot, scope.serverId),
            repository: operation.repository,
            source: operation.source,
        });
        if (plan.kind === 'refused') {
            return textResult('failed', plan.text);
        }
        const { session } = operation;
        if (session === undefined) {
            return textResult(
                'failed',
                `Haus Server sent no session for the checkout of ${operation.repository}. Update Haus Server and Haus Computer, then check out again.`
            );
        }
        const git = githubAppGit(scope.dataRoot, scope.serverId, {
            access: 'write',
            invocationId: context.invocationId,
        });
        let clone: RepoCheckoutFound | null = null;
        let folder = plan.kind === 'folder' ? plan.path : plan.target;
        const withClone = (result: OperationResult) =>
            clone ? { ...result, repoClone: clone } : result;
        try {
            if (plan.kind === 'clone') {
                clone = await cloneRepo({
                    git,
                    repository: operation.repository,
                    signal: context.signal,
                    target: plan.target,
                });
                folder = clone.path;
            }
            const { agentId } = context;
            const { repository } = operation;
            const receipt = await checkoutAgentWorktree({
                ...scope,
                agentId,
                folder,
                git,
                ref: operation.ref,
                repository,
                session,
                sessionGeneration: context.sessionGeneration,
                signal: context.signal,
            });
            context.releaseSlot();
            const setup =
                session.kind === 'task'
                    ? await setups.setUp({
                          created: !receipt.reused,
                          signal: context.signal,
                          target: { agentId, path: receipt.path, repository },
                          waitMs: startedAt + context.timeoutMs - replyMarginMs - Date.now(),
                      })
                    : null;
            return withClone(
                textResult(
                    'completed',
                    agentCheckoutText(receipt, {
                        setup,
                        startsThere: isSameRepo(context.startRepo, repository),
                    })
                )
            );
        } catch (cause) {
            const stopped = stoppedOutcome(context.signal);
            if (stopped) {
                return withClone(
                    textResult(
                        stopped,
                        `Stopped before the worktree of ${operation.repository} was ready.`
                    )
                );
            }
            if (cause instanceof RepoCheckoutError) {
                return withClone(textResult('failed', cause.message));
            }
            throw cause;
        }
    };
    return runner;
}
