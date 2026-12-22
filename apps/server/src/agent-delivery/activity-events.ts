import EventEmitter, { on } from 'node:events';
import { type AgentActivityEvent, agentActivityEventSchema } from '@haus/api';
import { noteRealtimeChange, noteRealtimeStream } from '../realtime/changes.ts';

const eventName = 'agent.activity.committed';
const emitter = new EventEmitter();

emitter.setMaxListeners(0);

export function publishCommittedAgentActivity(event: AgentActivityEvent) {
    const parsed = agentActivityEventSchema.parse(event);
    noteRealtimeChange(eventName, parsed.serverId);
    emitter.emit(eventName, parsed);
    return parsed;
}

export async function* subscribeToCommittedAgentActivity(signal?: AbortSignal) {
    noteRealtimeStream('agent.onActivity', eventName);
    const iterator = signal ? on(emitter, eventName, { signal }) : on(emitter, eventName);

    for await (const [event] of iterator) {
        yield agentActivityEventSchema.parse(event);
    }
}
