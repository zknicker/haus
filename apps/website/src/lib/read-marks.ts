import type { RealtimeChanges, RealtimeMark } from '@haus/api/realtime-changes';
import type { Query, QueryCache, QueryClient } from '@tanstack/react-query';

export interface ReadMarks {
    current(query: Query, stream: string, changes: RealtimeChanges | undefined): boolean;
    hear(answer: unknown, heard: RealtimeMark): void;
    mark(): number;
    marked(query: Query): boolean;
    predates(query: Query, mark: number): boolean;
}

interface Beginning {
    epoch: number;
    heard: RealtimeMark | null;
}

const installed = new WeakMap<QueryClient, ReadMarks>();

export function readMarks(queryClient: QueryClient) {
    let marks = installed.get(queryClient);
    if (!marks) {
        marks = createReadMarks(queryClient.getQueryCache());
        installed.set(queryClient, marks);
    }
    return marks;
}

function createReadMarks(cache: QueryCache) {
    let epoch = 0;
    let latest: RealtimeMark | null = null;
    const answers = new WeakMap<object, RealtimeMark>();
    const fetchBegan = new WeakMap<Query, Beginning>();
    const dataBegan = new WeakMap<Query, Beginning>();
    cache.subscribe((event) => {
        if (event.type !== 'updated') {
            return;
        }
        const { action, query } = event;
        if (action.type === 'fetch') {
            if (!isFetchMore(action.meta)) {
                fetchBegan.set(query, { epoch, heard: latest });
            }
        } else if (action.type === 'success' && !action.manual) {
            const began = fetchBegan.get(query);
            if (began) {
                const answered = isObject(action.data) ? answers.get(action.data) : undefined;
                dataBegan.set(query, { epoch: began.epoch, heard: answered ?? began.heard });
            }
        }
    });
    const beginning = (query: Query) =>
        (query.state.fetchStatus === 'idle' ? dataBegan : fetchBegan).get(query);
    return {
        current: (query, stream, changes) => {
            const heard = beginning(query)?.heard;
            const changed = changes?.streams[stream];
            return (
                heard?.process === changes?.process &&
                heard !== undefined &&
                heard !== null &&
                changed !== undefined &&
                changed <= heard.sequence
            );
        },
        hear: (answer, heard) => {
            if (isObject(answer)) {
                answers.set(answer, heard);
            }
            if (latest?.process !== heard.process || latest.sequence < heard.sequence) {
                latest = heard;
            }
        },
        mark: () => {
            epoch += 1;
            return epoch;
        },
        marked: (query) => Boolean(beginning(query)?.heard),
        predates: (query, mark) => (beginning(query)?.epoch ?? 0) < mark,
    } satisfies ReadMarks;
}

function isFetchMore(meta: unknown) {
    return isObject(meta) && 'fetchMore' in meta;
}

function isObject(value: unknown): value is object {
    return typeof value === 'object' && value !== null;
}
