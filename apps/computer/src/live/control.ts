import type { LiveActivity, LiveSurface } from '@haus/api';
import { textResult, type OperationRunner } from '../invocations/operation.ts';

interface Target {
    agentId: string;
    serverId: string;
}

function matches(target: Target, serverId: string, agentId: string) {
    return target.serverId === serverId && target.agentId === agentId;
}

export class ScreenControl {
    private running = 0;
    private holder: (Target & { id: string }) | null = null;
    private pending: (Target & { complete: (ok: boolean) => void }) | null = null;

    take(id: string, serverId: string, agentId: string) {
        if (this.pending && !matches(this.pending, serverId, agentId)) {
            return false;
        }
        if (this.holder !== null || this.running) {
            return false;
        }
        this.holder = { id, serverId, agentId };
        return true;
    }

    owns(id: string) {
        return this.holder?.id === id;
    }

    release(id: string, reason: 'return' | 'switch' | 'disconnect') {
        if (this.holder?.id !== id) {
            return;
        }
        const { serverId, agentId } = this.holder;
        this.holder = null;
        if (reason !== 'switch' && this.pending && matches(this.pending, serverId, agentId)) {
            this.pending.complete(reason === 'return');
        }
    }

    wrap<Kind extends LiveSurface>(
        kind: Kind,
        serverId: string,
        send: (frame: LiveActivity) => boolean,
        run: OperationRunner<Kind>
    ) {
        const wrapped: OperationRunner<Kind> = async (operation, context) => {
            const { agentId, invocationId, signal } = context;
            const report = (phase: LiveActivity['phase']) =>
                send({ type: 'live-activity', agentId, surface: kind, invocationId, phase });
            const handoff =
                'args' in operation &&
                Array.isArray(operation.args) &&
                operation.args[0] === 'handoff';
            if (
                this.pending ||
                (this.holder && !(handoff && matches(this.holder, serverId, agentId)))
            ) {
                return textResult(
                    'failed',
                    'A person is taking over this Computer. Wait for them to give it back.'
                );
            }
            if (handoff) {
                if (signal.aborted) {
                    return textResult('cancelled', '');
                }
                const { promise, resolve } = Promise.withResolvers<boolean>();
                const cancel = () => resolve(false);
                this.pending = { serverId, agentId, complete: resolve };
                signal.addEventListener('abort', cancel, { once: true });
                try {
                    if (report('request') && (await promise)) {
                        return textResult(
                            'completed',
                            'The person gave control back. Check the current screen before continuing.'
                        );
                    }
                    return textResult(
                        'failed',
                        'The handoff ended without confirmation. Ask the person before continuing.'
                    );
                } finally {
                    signal.removeEventListener('abort', cancel);
                    this.pending = null;
                    report('idle');
                }
            }
            this.running++;
            report('work');
            try {
                return await run(operation, context);
            } finally {
                this.running--;
                report('idle');
            }
        };
        return wrapped;
    }
}
export const screenControl = new ScreenControl();
