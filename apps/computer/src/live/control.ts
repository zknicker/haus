import type { LiveActivity, LiveSurface } from '@haus/api';
import { textResult, type OperationRunner } from '../invocations/operation.ts';

export class ScreenControl {
    private running = 0;
    private holder: string | null = null;
    private pending: { serverId: string; agentId: string; complete: (ok: boolean) => void } | null =
        null;

    take(id: string, serverId: string, agentId: string) {
        if (
            this.pending &&
            (this.pending.serverId !== serverId || this.pending.agentId !== agentId)
        ) {
            return false;
        }
        if (this.holder !== null || this.running) {
            return false;
        }
        this.holder = id;
        return true;
    }

    owns(id: string) {
        return this.holder === id;
    }

    release(
        id: string,
        serverId: string,
        agentId: string,
        reason: 'return' | 'switch' | 'disconnect'
    ) {
        if (!this.owns(id)) {
            return;
        }
        this.holder = null;
        if (
            reason !== 'switch' &&
            this.pending?.serverId === serverId &&
            this.pending.agentId === agentId
        ) {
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
            if (this.holder || this.pending) {
                return textResult(
                    'failed',
                    'A person is taking over this Computer. Wait for them to give it back.'
                );
            }
            if (
                'args' in operation &&
                Array.isArray(operation.args) &&
                operation.args[0] === 'handoff'
            ) {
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
