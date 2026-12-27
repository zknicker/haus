import type { InvocationOperation, InvocationRefusal, InvocationRequestFrame } from '@haus/api';
import { readAgentAccess } from '../computer-access/agent-access.ts';
import { desktopGateRefusal } from '../computer-use/computer-use-gate.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { AppBrowsers } from '../server-browser/app-browsers.ts';
import { toolTarget } from '../server-browser/browser-target.ts';
import { readRunPlacement } from './invocation-placement.ts';

export type InvocationVerdict =
    | { kind: 'offline' }
    | { kind: 'refuse'; outcome: 'failed' | 'offline'; refusal: InvocationRefusal }
    | { kind: 'send' };

export async function decideInvocation(
    db: HausDatabase,
    input: {
        frame: InvocationRequestFrame;
        browsers: AppBrowsers;
        home: string | null;
        isOnline: (computerId: string) => boolean;
        placementGeneration: number;
        serverId: string;
    }
) {
    const { frame, serverId } = input;
    if (frame.computer === undefined) {
        const run = await readRunPlacement(db, { ...frame, serverId });
        if (run !== null && run !== input.placementGeneration) {
            return { candidates: [], computerId: input.home, verdict: refused('moved') };
        }
    }
    const target = await toolTarget(db, input);
    if (target.kind === 'app') {
        const verdict: InvocationVerdict = { kind: 'send' };
        return { candidates: [], computerId: target.computerId, verdict };
    }
    if (target.kind === 'blocked') {
        return { candidates: [], computerId: target.computerId, verdict: refused('no-access') };
    }
    if (target.kind === 'not-found') {
        return { candidates: target.candidates, computerId: null, verdict: refused('not-found') };
    }
    const { computerId } = target;
    if (computerId === null) {
        const offline: InvocationVerdict = { kind: 'offline' };
        return { candidates: [], computerId, verdict: offline };
    }
    const verdict = await gateInvocation(db, {
        agentId: frame.agentId,
        computerId,
        online: input.isOnline(computerId),
        operation: frame.operation,
        serverId,
    });
    const gone = verdict.kind === 'refuse' && verdict.refusal === 'not-found';
    return { candidates: [], computerId: gone ? null : computerId, verdict };
}

export async function gateInvocation(
    db: HausDatabase,
    input: {
        agentId: string;
        computerId: string;
        online: boolean;
        operation: InvocationOperation;
        serverId: string;
    }
) {
    const access = await readAgentAccess(db, input);
    if (access !== 'allowed') {
        return refused(access);
    }
    if (input.operation.kind === 'desktop') {
        const cause = await desktopGateRefusal(db, input);
        if (cause) {
            return refused(cause);
        }
    }
    const verdict: InvocationVerdict = input.online ? { kind: 'send' } : { kind: 'offline' };
    return verdict;
}

function refused(refusal: InvocationRefusal) {
    const verdict: InvocationVerdict = {
        kind: 'refuse',
        outcome: refusal === 'offline' ? 'offline' : 'failed',
        refusal,
    };
    return verdict;
}
