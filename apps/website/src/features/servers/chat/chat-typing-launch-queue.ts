import {
    admitChatTypingLaunch,
    type ChatTypingFace,
    type ChatTypingLaunchPath,
    planChatTypingLaunch,
} from './chat-typing-launch.ts';

export const chatTypingLaunchStaleMs = 500;

export function isStaleChatTypingLaunch(item: Pick<ChatTypingLaunch, 'admittedAt'>, now: number) {
    return now - item.admittedAt > chatTypingLaunchStaleMs;
}

export interface ChatTypingLaunch {
    admittedAt: number;
    face: ChatTypingFace;
    id: number;
    origin: { x: number; y: number };
    path: ChatTypingLaunchPath;
}

export interface ChatTypingLaunchQueueOptions {
    isHidden: () => boolean;
    measure: () => { x: number; y: number } | null;
    now: () => number;
    schedule: (run: () => void, delayMs: number) => () => void;
}

export interface ChatTypingLaunchQueue {
    dispose: () => void;
    drop: () => void;
    finish: (id: number) => void;
    getSnapshot: () => readonly ChatTypingLaunch[];
    launch: (face: ChatTypingFace) => void;
    subscribe: (listener: () => void) => () => void;
}

export function createChatTypingLaunchQueue(options: ChatTypingLaunchQueueOptions) {
    const gate = {
        direction: 1 as 1 | -1,
        inFlight: 0,
        lastFace: null as ChatTypingFace | null,
        lastLaunchAt: null as number | null,
        lastOrigin: null as { x: number; y: number } | null,
        nextId: 0,
    };
    const pending = new Set<() => void>();
    const listeners = new Set<() => void>();
    let launches: readonly ChatTypingLaunch[] = [];

    const publish = (next: readonly ChatTypingLaunch[]) => {
        launches = next;
        for (const listener of listeners) {
            listener();
        }
    };
    const remove = (id: number) => {
        if (!launches.some((item) => item.id === id)) {
            return;
        }
        gate.inFlight = Math.max(0, gate.inFlight - 1);
        publish(launches.filter((item) => item.id !== id));
    };
    const start = (face: ChatTypingFace) => {
        const origin = options.measure() ?? gate.lastOrigin;
        if (!origin || options.isHidden()) {
            gate.inFlight = Math.max(0, gate.inFlight - 1);
            return;
        }
        const path = planChatTypingLaunch(gate.direction);
        gate.direction = path.dx < 0 ? -1 : 1;
        gate.lastOrigin = origin;
        gate.nextId += 1;
        publish([...launches, { admittedAt: options.now(), face, id: gate.nextId, origin, path }]);
    };
    const clearPending = () => {
        for (const cancel of pending) {
            cancel();
        }
        pending.clear();
    };

    return {
        dispose: clearPending,
        drop: () => {
            clearPending();
            gate.inFlight = 0;
            if (launches.length > 0) {
                publish([]);
            }
        },
        finish: remove,
        getSnapshot: () => launches,
        launch: (face) => {
            if (options.isHidden()) {
                return;
            }
            const now = options.now();
            const delay = admitChatTypingLaunch(gate, now, face);
            if (delay === null) {
                return;
            }
            gate.inFlight += 1;
            gate.lastFace = face;
            gate.lastLaunchAt = now + delay;
            if (delay === 0) {
                start(face);
                return;
            }
            const cancel = options.schedule(() => {
                pending.delete(cancel);
                start(face);
            }, delay);
            pending.add(cancel);
        },
        subscribe: (listener) => {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
    } satisfies ChatTypingLaunchQueue;
}
