import {
    type DispatchKey,
    dispatchIdOf,
    type InvocationResultFrame,
    type InvokeResult,
    invokeAcceptedSchema,
    invokeResultSchema,
    invokeStartedSchema,
} from '@haus/api';
import { onAgentLifecycle } from '../agent-delivery/lifecycle.ts';
import type { ComputerConnections } from '../computers/connections.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { recordRepoClone } from '../repos/record-repo-clone.ts';
import type { RunnerLink } from '../runner/runner-link.ts';
import { appTarget } from '../server-browser/browser-target.ts';
import { createDesktopLeases } from './desktop-lease.ts';
import { createFenceEpochs } from './fence-epochs.ts';
import { machineResultAnswer, settledAnswer } from './invocation-answers.ts';
import { type InvocationClock, systemInvocationClock } from './invocation-clock.ts';
import { noticeAnswer } from './invocation-frames.ts';
import { reattachInvocations } from './invocation-reattach.ts';
import { createInvocationRequests } from './invocation-request.ts';
import {
    recordAccepted,
    recordOpenInvocationsUnknown,
    recordResult,
    recordSentRefusal,
    recordUnknown,
} from './invocation-store.ts';
import { createInvocationWindows } from './invocation-window.ts';
import {
    announceDesktopActivity,
    announceStarted,
    dropUnstarted,
    type OpenInvocation,
    stopDesktopCommands,
    stoppedResult,
} from './open-invocations.ts';

export type InvocationRouter = ReturnType<typeof routeInvocations>;

interface SessionArchiveTarget {
    agentId: string;
    computerId: string;
    generation: number;
    serverId: string;
}

interface RouterInput {
    appOrigin: string;
    clock: InvocationClock;
    computers: Pick<
        ComputerConnections,
        'hasAttachment' | 'isOnline' | 'send' | 'appBrowsers' | 'requestBrowser'
    >;
    db: HausDatabase;
    runner: Pick<RunnerLink, 'send' | 'understands'>;
}

export async function openInvocationRouter(
    input: Omit<RouterInput, 'clock'> & { clock: InvocationClock | undefined }
) {
    await recordOpenInvocationsUnknown(input.db);
    return routeInvocations({ ...input, clock: input.clock ?? systemInvocationClock });
}

function routeInvocations(input: RouterInput) {
    const { appOrigin, clock, computers, db } = input;
    const open = new Map<string, OpenInvocation>();
    const byDispatch = new Map<string, string>();
    const undelivered = new Map<string, InvocationResultFrame>();
    const fenceEpochs = createFenceEpochs();
    const settling = new Map<string, Promise<boolean>>();
    const desktopLeases = createDesktopLeases(clock);
    const stopSettleWatch = onAgentLifecycle((event) => {
        if (event.phase !== 'settled') {
            return;
        }
        desktopLeases.releaseRun(event.runId);
        for (const invocation of open.values()) {
            if (invocation.key.runId === event.runId) {
                invocation.runSettled = true;
            }
        }
    });

    function answer(frame: InvocationResultFrame) {
        if (!input.runner.send(frame)) {
            undelivered.set(dispatchIdOf(frame), frame);
        }
    }

    function forget(invocationId: string) {
        const invocation = open.get(invocationId);
        invocation?.window.cancel();
        open.delete(invocationId);
        if (invocation) {
            byDispatch.delete(dispatchIdOf(invocation.key));
            announceDesktopActivity(invocation);
            if (invocation.command.operation.kind === 'desktop') {
                desktopLeases.refresh(invocation, {
                    agentId: invocation.command.agentId,
                    runId: invocation.key.runId,
                });
            }
        }
    }

    async function expire(invocationId: string) {
        const invocation = open.get(invocationId);
        forget(invocationId);
        if (invocation) {
            if (appTarget(invocation.computerId)) {
                computers.appBrowsers.cancel(invocation.computerId, invocationId);
            } else {
                dropUnstarted(computers, invocation.computerId, invocationId);
            }
        }
        const record = await recordUnknown(db, invocationId);
        if (record && invocation) {
            answer(
                noticeAnswer({ ...invocation.key, agentId: record.agentId }, 'unknown', record.id)
            );
        }
    }

    const windows = createInvocationWindows({ clock, computers, expire, open });

    const request = createInvocationRequests({
        answer,
        appOrigin,
        byDispatch,
        computers,
        db,
        desktopLeases,
        fenceEpochs,
        forget,
        open,
        settle,
        start: windows.start,
        openWindow: windows.open,
        runner: input.runner,
        settling,
    });

    function cancel(key: DispatchKey) {
        const invocationId = byDispatch.get(dispatchIdOf(key));
        const invocation = invocationId ? open.get(invocationId) : undefined;
        if (!(invocationId && invocation)) {
            return;
        }
        invocation.cancelled = true;
        computers.send(invocation.computerId, { invocationId, type: 'invoke-cancel' });
    }

    async function settle(computerId: string, result: InvokeResult, local?: OpenInvocation) {
        const settled = settleResult(computerId, result, local);
        const answered = settled.catch(() => false);
        settling.set(result.invocationId, answered);
        try {
            await settled;
        } finally {
            if (settling.get(result.invocationId) === answered) {
                settling.delete(result.invocationId);
            }
        }
    }

    async function settleResult(
        computerId: string,
        result: InvokeResult,
        local: OpenInvocation | undefined
    ) {
        const invocation = local ?? open.get(result.invocationId);
        const settlement = await recordResult(db, computerId, result);
        if (!local) {
            computers.send(computerId, {
                invocationId: result.invocationId,
                type: 'invoke-result-ack',
            });
        }
        if (settlement.kind !== 'finished') {
            return false;
        }
        forget(result.invocationId);
        if (result.repoClone && clonedBy(invocation, result.repoClone.repository)) {
            await recordRepoClone(db, computerId, result.repoClone);
        }
        answer(
            await machineResultAnswer(db, {
                appOrigin,
                fenced: invocation?.fenced === true,
                homeComputerId: invocation ? invocation.homeComputerId : undefined,
                record: settlement.record,
                result,
                stopped: invocation?.stopped === true,
            })
        );
        return true;
    }

    async function settleUnsent(invocationId: string, invocation: OpenInvocation) {
        if (!invocation.fenced) {
            await settle(invocation.computerId, stoppedResult(invocationId), invocation);
            return;
        }
        forget(invocationId);
        const record = await recordSentRefusal(db, invocationId, 'no-access');
        if (record) {
            answer(await settledAnswer(db, { appOrigin, record }));
        }
    }

    const { attaching, fence, reattach } = reattachInvocations({
        answer,
        appOrigin,
        computers,
        db,
        forget,
        open,
        settleUnsent,
    });

    return {
        cancel,
        close() {
            stopSettleWatch();
            desktopLeases.close();
            for (const invocationId of [...open.keys()]) {
                forget(invocationId);
            }
        },
        computerAttached(computerId: string) {
            void reattach(computerId).catch((error: unknown) =>
                console.error('[haus] invocation reattach failed', error)
            );
        },
        computerAttaching: attaching,
        fenceAgent(target: { agentId: string; computerId: string; serverId: string }) {
            fenceEpochs.bump(target);
            desktopLeases.releaseAgent(target.agentId, target);
            return fence(target);
        },
        archiveSession(target: SessionArchiveTarget) {
            desktopLeases.releaseAgent(target.agentId);
            computers.send(target.computerId, {
                agentId: target.agentId,
                generation: target.generation,
                type: 'task-archive',
            });
        },
        async ingestComputerFrame(computerId: string, frame: unknown) {
            const accepted = invokeAcceptedSchema.safeParse(frame);
            if (accepted.success) {
                const invocation = open.get(accepted.data.invocationId);
                if (invocation?.computerId === computerId) {
                    invocation.accepted = true;
                }
                await recordAccepted(db, accepted.data.invocationId, computerId);
                return true;
            }
            const started = invokeStartedSchema.safeParse(frame);
            if (started.success) {
                const { invocationId } = started.data;
                const invocation = open.get(invocationId);
                if (invocation?.computerId === computerId && !invocation.started) {
                    windows.start(invocationId, invocation);
                    announceStarted(input.runner, invocation);
                }
                return true;
            }
            const result = invokeResultSchema.safeParse(frame);
            if (result.success) {
                await settle(computerId, result.data);
                return true;
            }
            return false;
        },
        request,
        stopDesktop: (target: { computerId: string; serverId: string }) =>
            stopDesktopCommands(open, computers, target),
        runnerAttached() {
            for (const [dispatchId, frame] of undelivered) {
                if (!input.runner.send(frame)) {
                    return;
                }
                undelivered.delete(dispatchId);
            }
        },
    };
}

function clonedBy(invocation: OpenInvocation | undefined, repository: string) {
    const operation = invocation?.command.operation;
    return (
        operation?.kind === 'repo-checkout' &&
        operation.source?.kind === 'clone' &&
        operation.repository.toLowerCase() === repository.toLowerCase()
    );
}
