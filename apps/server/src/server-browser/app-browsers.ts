import { EventEmitter, on } from 'node:events';
import type { InvokeCommand, InvokeResult } from '@haus/api';
import { createOpaqueId } from '../postgres/opaque-id.ts';

interface Share {
    agentId: string;
    serverId: string;
    userId: string;
    sessionId: string;
    domains: string[];
}
type Request =
    | { kind: 'invoke'; invocationId: string; args: string[] }
    | { kind: 'cancel'; invocationId: string }
    | { kind: 'end' };
export interface BrowserReply {
    browserId: string;
    invocationId: string;
    outcome: 'completed' | 'failed' | 'cancelled';
    text: string;
}
interface Host extends Share {
    id: string;
    send: (request: Request) => void;
    pending: Map<string, (result: InvokeResult) => void>;
}
export class AppBrowsers {
    private readonly hosts = new Map<string, Host>();

    async *share(input: Share, signal?: AbortSignal) {
        const events = new EventEmitter();
        const messages = on(events, 'message', { signal });
        const id = createOpaqueId('brw');
        const host: Host = {
            ...input,
            id,
            send: (request) => events.emit('message', request),
            pending: new Map(),
        };
        const prior = this.find(input.serverId, input.agentId, input.userId);
        if (prior) {
            this.disconnect(prior);
        }
        this.hosts.set(id, host);
        try {
            yield { kind: 'ready' as const, browserId: id, domains: input.domains };
            for await (const [request] of messages) {
                if (request.kind === 'end') {
                    return;
                }
                yield request as Exclude<Request, { kind: 'end' }>;
            }
        } finally {
            await messages.return?.();
            this.disconnect(host);
        }
    }
    find(serverId: string, agentId: string, userId: string) {
        return [...this.hosts.values()].find(
            (host) =>
                host.serverId === serverId && host.agentId === agentId && host.userId === userId
        );
    }

    revoke(serverId: string, agentId: string) {
        for (const host of this.hosts.values()) {
            if (host.serverId === serverId && host.agentId === agentId) {
                this.disconnect(host);
            }
        }
    }
    invoke(id: string, command: InvokeCommand, finish: (result: InvokeResult) => void) {
        const host = this.hosts.get(id);
        const { operation, invocationId } = command;
        if (!host || operation.kind !== 'browser' || host.agentId !== command.agentId) {
            return false;
        }
        host.pending.set(invocationId, finish);
        host.send({ kind: 'invoke', invocationId, args: operation.args });
        return true;
    }

    cancel(id: string, invocationId: string) {
        const host = this.hosts.get(id);
        if (host?.pending.has(invocationId)) {
            host.send({ kind: 'cancel', invocationId });
        }
    }

    reply(input: BrowserReply, sessionId: string) {
        const host = this.hosts.get(input.browserId);
        const finish = host?.pending.get(input.invocationId);
        if (!host || host.sessionId !== sessionId || !finish) {
            return false;
        }
        host.pending.delete(input.invocationId);
        finish({
            type: 'invoke-result',
            invocationId: input.invocationId,
            outcome: input.outcome,
            output: { kind: 'text', text: input.text },
            truncated: false,
        });
        return true;
    }

    private disconnect(host: Host) {
        this.hosts.delete(host.id);
        host.send({ kind: 'end' });
        for (const [invocationId, finish] of host.pending) {
            finish({
                type: 'invoke-result',
                invocationId,
                outcome: 'unknown',
                output: { kind: 'text', text: '' },
                truncated: false,
            });
        }
        host.pending.clear();
    }
}
