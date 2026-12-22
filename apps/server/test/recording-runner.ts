import { type RunnerDownFrame, type RunnerFeature, runnerFeatures } from '@haus/api';
import type { RunnerWire } from '../src/agent-delivery/loop-host.ts';

export class RecordingRunner implements RunnerWire {
    readonly sent: RunnerDownFrame[] = [];
    private agentIds: ReadonlySet<string> = new Set();
    private draining = false;
    private online = false;
    private understood: readonly RunnerFeature[] = runnerFeatures;

    attachOlder(...agentIds: string[]) {
        this.attach(...agentIds);
        this.understood = [];
    }

    attach(...agentIds: string[]) {
        this.understood = runnerFeatures;
        this.draining = false;
        this.online = true;
        this.agentIds = new Set(agentIds);
    }

    detach() {
        this.online = false;
    }

    drain() {
        this.draining = true;
    }

    isDraining() {
        return this.draining;
    }

    isOnline() {
        return this.online;
    }

    understands(feature: RunnerFeature) {
        return this.understood.includes(feature);
    }

    send(frame: RunnerDownFrame) {
        const agentId = agentIdOf(frame);
        if (!(this.online && agentId && this.agentIds.has(agentId))) {
            return false;
        }
        this.sent.push(frame);
        return true;
    }

    framesOfType<T extends RunnerDownFrame['type']>(type: T) {
        return this.sent.filter(
            (frame): frame is Extract<RunnerDownFrame, { type: T }> => frame.type === type
        );
    }

    starts() {
        return this.framesOfType('runner-start').map((frame) => frame.start);
    }

    startFrames() {
        return this.framesOfType('runner-start');
    }
}

function agentIdOf(frame: RunnerDownFrame) {
    if (frame.type === 'runner-start') {
        return frame.start.agentId;
    }
    return 'agentId' in frame ? frame.agentId : null;
}
