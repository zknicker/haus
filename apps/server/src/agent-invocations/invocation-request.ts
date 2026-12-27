import {
    dispatchIdOf,
    type InvocationRequestFrame,
    type InvokeResult,
    type InvocationResultFrame,
    invocationGraceMs,
    invocationQueueBoundMs,
} from '@haus/api';
import type { ComputerConnections } from '../computers/connections.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { RunnerLink } from '../runner/runner-link.ts';
import { browserInventory } from '../server-browser/browser-inventory.ts';
import {
    appTarget,
    browserPolicy,
    browserRoutes,
    shareForRun,
} from '../server-browser/browser-target.ts';
import type { DesktopLeases } from './desktop-lease.ts';
import type { createFenceEpochs } from './fence-epochs.ts';
import { offlineAnswer, settledAnswer } from './invocation-answers.ts';
import { leaseDesktop } from './invocation-desktop.ts';
import { clampTimeoutMs, invokeCommand, noticeAnswer } from './invocation-frames.ts';
import { decideInvocation } from './invocation-gate.ts';
import { bindRunnerUpload } from './invocation-payloads.ts';
import { gateSend } from './invocation-send-gate.ts';
import {
    type InvocationRecord,
    readAgentMachine,
    recordInvocation,
    recordSendFailure,
} from './invocation-store.ts';
import type { createInvocationWindows } from './invocation-window.ts';
import {
    announceDesktopActivity,
    announceStarted,
    type OpenInvocation,
} from './open-invocations.ts';

export function createInvocationRequests(deps: {
    answer(frame: InvocationResultFrame): void;
    appOrigin: string;
    byDispatch: Map<string, string>;
    computers: Pick<ComputerConnections, 'isOnline' | 'send' | 'appBrowsers' | 'requestBrowser'>;
    db: HausDatabase;
    desktopLeases: DesktopLeases;
    fenceEpochs: ReturnType<typeof createFenceEpochs>;
    forget(invocationId: string): void;
    open: Map<string, OpenInvocation>;
    start: ReturnType<typeof createInvocationWindows>['start'];
    settle: (id: string, result: InvokeResult, invocation: OpenInvocation) => Promise<void>;
    openWindow: ReturnType<typeof createInvocationWindows>['open'];
    runner: Pick<RunnerLink, 'send' | 'understands'>;
    settling: ReadonlyMap<string, Promise<boolean>>;
}) {
    const {
        answer,
        appOrigin,
        byDispatch,
        computers,
        db,
        desktopLeases,
        fenceEpochs,
        forget,
        open,
        openWindow,
        runner,
        settling,
    } = deps;

    function startBrowser(invocation: OpenInvocation) {
        const { command, computerId } = invocation;
        const sent = computers.appBrowsers.invoke(computerId, command, (result) => {
            void deps
                .settle(computerId, result, invocation)
                .catch((error: unknown) => console.error('[haus] browser result failed', error));
        });
        if (sent) {
            deps.start(command.invocationId, invocation);
            announceStarted(runner, invocation);
        }
        return sent;
    }

    async function answerAgain(record: InvocationRecord) {
        const current = open.get(record.id);
        if (current?.started) {
            announceStarted(runner, current);
        }
        const ended = record.state === 'finished' || record.state === 'unknown';
        if (ended && !(await settling.get(record.id))) {
            answer(await settledAnswer(db, { appOrigin, record }));
        }
    }

    async function preparePreview(
        frame: InvocationRequestFrame,
        record: InvocationRecord,
        computerId: string
    ) {
        if (appTarget(computerId)) {
            return;
        }
        const host = await shareForRun(db, {
            serverId: record.serverId,
            frame,
            browsers: computers.appBrowsers,
        });
        if (host) {
            host.previewId = record.id;
        }
    }

    return async function request(input: InvocationRequestFrame) {
        const { frame, show } = browserCommand(input);
        const agent = await readAgentMachine(db, frame.agentId);
        if (!agent) {
            answer(noticeAnswer(frame, 'offline'));
            return;
        }
        if (asksForBrowsers(frame)) {
            answer(await browserInventory(db, computers, agent, frame));
            return;
        }
        const requestedAt = new Date();
        const decision = await leaseDesktop(db, desktopLeases, {
            decision: await decideInvocation(db, {
                frame,
                browsers: computers.appBrowsers,
                home: agent.computerId,
                isOnline: (computerId) => computers.isOnline(computerId),
                placementGeneration: agent.placementGeneration,
                serverId: agent.serverId,
            }),
            frame,
            serverId: agent.serverId,
        });
        const timeoutMs = clampTimeoutMs(frame.timeoutMs);
        const { created, record } = await recordInvocation(db, {
            computerId: decision.computerId,
            frame,
            requestedAt,
            serverId: agent.serverId,
            timeoutMs,
            verdict: decision.verdict,
        });
        if (!created) {
            await answerAgain(record);
            return;
        }
        if (frame.operation.kind === 'file-write' && frame.operation.bytes.kind === 'attachment') {
            await bindRunnerUpload(db, record, frame.operation.bytes.attachmentId);
        }
        const { computerId } = decision;
        if (decision.verdict.kind !== 'send' || computerId === null) {
            answer(
                await settledAnswer(db, {
                    appOrigin,
                    candidates: decision.candidates,
                    desktopHolder: decision.desktopHolder,
                    record,
                })
            );
            return;
        }
        const scope = {
            appOrigin,
            computerId,
            fenceEpochs,
            frame,
            placementGeneration: frame.computer === undefined ? agent.placementGeneration : null,
            record,
            serverId: agent.serverId,
        };
        const gated = appTarget(computerId)
            ? { kind: 'send' as const, operation: frame.operation }
            : await gateSend(db, scope);
        if (gated.kind === 'refused') {
            if (gated.answer) {
                answer(gated.answer);
            }
            return;
        }
        const followsStart = runner.understands('invocation-started');
        const startBoundMs = followsStart ? invocationQueueBoundMs : timeoutMs + invocationGraceMs;
        const command = invokeCommand(frame, {
            invocationId: record.id,
            operation: gated.operation,
            requestedAt,
            startBoundMs,
            startRepo: agent.startRepo,
            timeoutMs,
        });
        if (show) {
            await preparePreview(frame, record, computerId);
        }
        if (command.operation.kind === 'browser' && !appTarget(computerId)) {
            computers.send(
                computerId,
                browserPolicy(await browserRoutes(db, agent.serverId), computerId)
            );
        }
        const invocation: OpenInvocation = {
            accepted: false,
            cancelled: false,
            command,
            computerId,
            fenced: false,
            followsStart,
            homeComputerId: agent.computerId,
            key: { runId: frame.runId, seq: frame.seq, toolCallId: frame.toolCallId },
            runSettled: false,
            serverId: agent.serverId,
            started: false,
            stopped: false,
            window: openWindow(record.id, { followsStart, startBoundMs }),
        };
        open.set(record.id, invocation);
        byDispatch.set(dispatchIdOf(frame), record.id);
        const sent = appTarget(computerId)
            ? startBrowser(invocation)
            : computers.send(computerId, command);
        if (!sent) {
            forget(record.id);
            const failed = await recordSendFailure(db, record.id);
            answer(failed ? await offlineAnswer(db, failed) : noticeAnswer(frame, 'offline'));
            return;
        }
        announceDesktopActivity(invocation);
    };
}

function asksForBrowsers(frame: InvocationRequestFrame) {
    return frame.operation.kind === 'browser' && frame.operation.args[0] === 'browsers';
}

function browserCommand(input: InvocationRequestFrame) {
    const operation = input.operation;
    if (operation.kind !== 'browser' || operation.args[0] !== 'show') {
        return { frame: input, show: false };
    }
    const frame = {
        ...input,
        computer: input.computer ?? 'Haus browser',
        operation: { kind: 'browser', args: ['open', ...operation.args.slice(1)] },
    } satisfies InvocationRequestFrame;
    return { frame, show: true };
}
