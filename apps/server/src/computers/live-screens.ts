import { EventEmitter, on } from 'node:events';
import type { LiveActivity, LiveAction, LiveCommand, LiveEvent, LiveResult } from '@haus/api';
import { createOpaqueId } from '../postgres/opaque-id.ts';

interface Target {
    computerId: string;
    serverId: string;
    activity: LiveActivity;
    expiry?: ReturnType<typeof setTimeout>;
}
interface Viewer {
    computerId: string;
    id: string;
    deliver: (event: LiveEvent) => void;
}
const key = (server: string, agent: string) => JSON.stringify([server, agent]);

export class LiveScreens {
    private readonly targets = new Map<string, Target>();
    private readonly events = new EventEmitter();
    private readonly viewers = new Map<string, Viewer>();
    constructor(private readonly send: (computerId: string, command: LiveCommand) => boolean) {}
    report(serverId: string, computerId: string, activity: LiveActivity) {
        const id = key(serverId, activity.agentId);
        const previous = this.targets.get(id);
        if (
            (activity.phase === 'end' || activity.phase === 'idle') &&
            (previous?.computerId !== computerId ||
                previous.activity.invocationId !== activity.invocationId)
        ) {
            return;
        }
        clearTimeout(previous?.expiry);
        if (activity.phase === 'end') {
            this.targets.delete(id);
        } else {
            const target: Target = { computerId, serverId, activity };
            this.targets.set(id, target);
            if (activity.phase === 'idle') {
                target.expiry = setTimeout(() => {
                    if (this.viewers.has(computerId)) {
                        target.expiry?.refresh();
                        return;
                    }
                    this.report(serverId, computerId, { ...activity, phase: 'end' });
                }, 15 * 60_000);
                target.expiry.unref();
            }
        }
        this.events.emit(id);
    }
    target(serverId: string, agentId: string) {
        return this.targets.get(key(serverId, agentId));
    }
    async *watch(serverId: string, agentId: string, signal?: AbortSignal) {
        const updates = on(this.events, key(serverId, agentId), { signal });
        try {
            yield this.target(serverId, agentId);
            for await (const _event of updates) {
                yield this.target(serverId, agentId);
            }
        } finally {
            await updates.return?.();
        }
    }
    open(
        input: { computerId: string; agentId: string; surface: LiveActivity['surface'] },
        deliver: Viewer['deliver']
    ) {
        const { computerId, agentId, surface } = input;
        if (this.viewers.has(computerId)) {
            throw new Error('This Computer already has a viewer.');
        }
        const id = createOpaqueId('live');
        const send = (action: LiveCommand['action']) =>
            this.send(computerId, { type: 'live-command', id, action });
        const viewer = { id, computerId, deliver };
        this.viewers.set(computerId, viewer);
        if (!send({ kind: 'open', agentId, surface })) {
            this.viewers.delete(computerId);
            throw new Error('This Computer is offline.');
        }
        return {
            act: (action: LiveAction) => this.viewers.get(computerId) === viewer && send(action),
            close: () => {
                if (this.viewers.get(computerId) !== viewer) {
                    return;
                }
                this.viewers.delete(computerId);
                send({ kind: 'close' });
            },
        };
    }
    accept(computerId: string, result: LiveResult) {
        const viewer = this.viewers.get(computerId);
        if (viewer?.id === result.id) {
            viewer.deliver(result.event);
        }
    }
    disconnect(computerId: string) {
        const viewer = this.viewers.get(computerId);
        this.viewers.delete(computerId);
        viewer?.deliver({ kind: 'error', message: 'The Computer went offline.' });
        for (const [id, target] of this.targets) {
            if (target.computerId === computerId) {
                clearTimeout(target.expiry);
                this.targets.delete(id);
                this.events.emit(id);
            }
        }
    }
}
