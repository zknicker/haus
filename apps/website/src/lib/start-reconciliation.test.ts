import { expect, test } from 'bun:test';
import type { RealtimeChanges, RealtimeMark } from '@haus/api/realtime-changes';
import { QueryClient, QueryObserver } from '@tanstack/react-query';
import { queryClientDefaultOptions } from './query-policy.ts';
import { readMarks } from './read-marks.ts';
import { createStartReconciliation } from './start-reconciliation.ts';

const serverId = 'srv_one';
const stream = 'chat.onLifecycle';
const process = 'one';
const chats = ['chats'];

function openServer(changes: () => Promise<RealtimeChanges>, heardBefore?: RealtimeMark) {
    const queryClient = new QueryClient({ defaultOptions: queryClientDefaultOptions });
    const marks = readMarks(queryClient);
    if (heardBefore) {
        marks.hear(null, heardBefore);
    }
    const answers: ((data: object) => void)[] = [];
    let asked = 0;
    const starts = createStartReconciliation(queryClient, () => {
        asked += 1;
        return changes();
    });
    const observer = new QueryObserver(queryClient, {
        queryFn: () => new Promise<object>((resolve) => answers.push(resolve)),
        queryKey: chats,
    });
    observer.subscribe(() => undefined);
    return {
        answer: async (heard: RealtimeMark | null, data: object = {}) => {
            if (heard) {
                marks.hear(data, heard);
            }
            answers.at(-1)?.(data);
            await turn();
        },
        asked: () => asked,
        reads: () => answers.length,
        start: async () => {
            starts.run({ serverId, stream }, () => starts.queue({ exact: true, queryKey: chats }));
            starts.flush();
            await turn();
        },
    };
}

const turn = () => new Promise((resolve) => setTimeout(resolve, 0));

const lastChanged =
    (sequence: number, by = process) =>
    async () => ({
        process: by,
        streams: { [stream]: sequence },
    });

test('a first answer counts when nothing changed between it and the stream opening', async () => {
    const server = openServer(lastChanged(4));
    await server.answer({ process, sequence: 4 });

    await server.start();

    expect(server.asked()).toBe(1);
    expect(server.reads()).toBe(1);
});

test('a change between the read and the stream opening is read again', async () => {
    const server = openServer(lastChanged(5));
    await server.answer({ process, sequence: 4 });

    await server.start();

    expect(server.reads()).toBe(2);
});

test('a read still in flight at the start keeps going only when it began after the last change', async () => {
    const after = openServer(lastChanged(4), { process, sequence: 4 });
    await after.start();
    expect(after.reads()).toBe(1);

    const before = openServer(lastChanged(5), { process, sequence: 4 });
    await before.start();
    expect(before.reads()).toBe(2);

    const unknown = openServer(lastChanged(4));
    await unknown.start();
    expect(unknown.reads()).toBe(2);
});

test('an answer from a Server that has restarted since is read again', async () => {
    const server = openServer(lastChanged(1, 'two'));
    await server.answer({ process, sequence: 4 });

    await server.start();

    expect(server.reads()).toBe(2);
});

test('a stream the Server does not name is read again', async () => {
    const server = openServer(async () => ({ process, streams: {} }));
    await server.answer({ process, sequence: 4 });

    await server.start();

    expect(server.reads()).toBe(2);
});

test('an answer that carries no mark is read again without asking', async () => {
    const server = openServer(lastChanged(0));
    await server.answer(null);

    await server.start();

    expect(server.asked()).toBe(0);
    expect(server.reads()).toBe(2);
});

test('when the Server cannot say what changed, every read before the start is read again', async () => {
    const server = openServer(() => Promise.reject(new Error('offline')));
    await server.answer({ process, sequence: 4 });

    await server.start();

    expect(server.reads()).toBe(2);
});
