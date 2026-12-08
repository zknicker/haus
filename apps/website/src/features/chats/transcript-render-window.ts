import { getTranscriptItemKey } from './chat-transcript-item-utils.ts';
import {
    getEstimatedTranscriptRowSize,
    type TranscriptRenderRow,
} from './chat-transcript-row-model.ts';

export type TranscriptWindowAnchor = { kind: 'end' } | { kind: 'row'; rowId: string };

export interface TranscriptRenderWindow {
    admit(
        rows: readonly TranscriptRenderRow[],
        anchor: TranscriptWindowAnchor,
        budget: number
    ): void;
    connect(): void;
    disconnect(): void;
    isRendered(row: TranscriptRenderRow): boolean;
    observe(element: HTMLElement, row: TranscriptRenderRow): void;
    renderAroundMessage(
        rows: readonly TranscriptRenderRow[],
        messageId: string,
        budget: number
    ): boolean;
    subscribe(listener: () => void): () => void;
    unobserve(element: HTMLElement): void;
}

const overscanMargin = '100% 0px 100% 0px';
const viewportSelector = '[data-slot="message-scroller-viewport"]';

export function createTranscriptRenderWindow(): TranscriptRenderWindow {
    const renderAll = typeof IntersectionObserver === 'undefined';
    const renderedKeys = new Set<string>();
    const listeners = new Set<() => void>();
    const observed = new Map<Element, TranscriptRenderRow>();
    let knownRowIds: ReadonlySet<string> | null = null;
    let lastRows: readonly TranscriptRenderRow[] | null = null;
    let observer: IntersectionObserver | null = null;
    let root: HTMLElement | null = null;
    const startObserving = () => {
        observer = new IntersectionObserver(onIntersect, { root, rootMargin: overscanMargin });
        for (const element of observed.keys()) {
            observer.observe(element);
        }
    };

    const isRendered = (row: TranscriptRenderRow) =>
        renderAll || row.kind !== 'entry' || getRowKeys(row).some((key) => renderedKeys.has(key));
    const add = (row: TranscriptRenderRow) => {
        let added = false;
        for (const key of getRowKeys(row)) {
            if (!renderedKeys.has(key)) {
                renderedKeys.add(key);
                added = true;
            }
        }
        return added;
    };
    const render = (rows: Iterable<TranscriptRenderRow>) => {
        let added = false;
        for (const row of rows) {
            added = add(row) || added;
        }
        if (added) {
            for (const listener of listeners) {
                listener();
            }
        }
        return added;
    };
    const onIntersect = (entries: IntersectionObserverEntry[]) => {
        const near: TranscriptRenderRow[] = [];
        for (const entry of entries) {
            const row = observed.get(entry.target);
            if (row && entry.isIntersecting) {
                near.push(row);
                observed.delete(entry.target);
                observer?.unobserve(entry.target);
            }
        }
        render(near);
    };

    return {
        admit(rows, anchor, budget) {
            if (renderAll || rows === lastRows) {
                return;
            }
            lastRows = rows;
            if (knownRowIds === null) {
                if (rows.length === 0) {
                    return;
                }
                const index =
                    anchor.kind === 'row' ? rows.findIndex((r) => r.id === anchor.rowId) : -1;
                const [start, end] =
                    index >= 0
                        ? pickRowRange(rows, index, budget, budget)
                        : pickRowRange(rows, rows.length - 1, budget * 1.5, 0);
                rows.slice(start, end + 1).forEach(add);
            } else {
                admitNewRows(rows, knownRowIds, isRendered, add, budget);
            }
            knownRowIds = new Set(rows.map((row) => row.id));
        },
        connect() {
            if (!observer && root && observed.size > 0) {
                startObserving();
            }
        },
        disconnect() {
            observer?.disconnect();
            observer = null;
        },
        isRendered,
        observe(element, row) {
            if (isRendered(row)) {
                return;
            }
            root ??= element.closest<HTMLElement>(viewportSelector);
            if (!root) {
                return;
            }
            observed.set(element, row);
            if (observer) {
                observer.observe(element);
            } else {
                startObserving();
            }
        },
        renderAroundMessage(rows, messageId, budget) {
            const index = rows.findIndex((row) => rowContainsMessage(row, messageId));
            if (index < 0) {
                return false;
            }
            const [start, end] = pickRowRange(rows, index, budget, budget);
            return render(rows.slice(start, end + 1));
        },
        subscribe(listener) {
            listeners.add(listener);
            return () => {
                listeners.delete(listener);
            };
        },
        unobserve(element) {
            if (observed.delete(element)) {
                observer?.unobserve(element);
            }
        },
    };
}

export function pickRowRange(
    rows: readonly TranscriptRenderRow[],
    index: number,
    above: number,
    below: number
): [number, number] {
    let end = index;
    let belowHeight = getEstimatedTranscriptRowSize(rows[index]);
    while (end + 1 < rows.length && belowHeight < below) {
        end += 1;
        belowHeight += getEstimatedTranscriptRowSize(rows[end]);
    }
    let start = index;
    let aboveHeight = 0;
    while (start > 0 && aboveHeight < above) {
        start -= 1;
        aboveHeight += getEstimatedTranscriptRowSize(rows[start]);
    }
    return [start, end];
}

export function rowContainsMessage(row: TranscriptRenderRow, messageId: string) {
    return (
        row.kind === 'entry' &&
        getEntryItems(row).some(
            (item) =>
                item.kind === 'row' &&
                item.row.kind === 'message' &&
                item.row.message.id === messageId
        )
    );
}

function admitNewRows(
    rows: readonly TranscriptRenderRow[],
    knownRowIds: ReadonlySet<string>,
    isRendered: (row: TranscriptRenderRow) => boolean,
    add: (row: TranscriptRenderRow) => boolean,
    budget: number
) {
    let previousRendered = false;
    let waiting: TranscriptRenderRow[] = [];
    for (const row of rows) {
        if (row.kind !== 'entry') {
            waiting.push(row);
            continue;
        }
        if (!(knownRowIds.has(row.id) || isRendered(row))) {
            if (previousRendered) {
                add(row);
            } else {
                waiting.push(row);
            }
            continue;
        }
        previousRendered = isRendered(row);
        if (previousRendered) {
            renderTail(waiting, budget, add);
        }
        waiting = [];
    }
}

function renderTail(
    rows: readonly TranscriptRenderRow[],
    budget: number,
    add: (row: TranscriptRenderRow) => boolean
) {
    let height = 0;
    for (let index = rows.length - 1; index >= 0 && height < budget; index -= 1) {
        const row = rows[index] as TranscriptRenderRow;
        add(row);
        height += getEstimatedTranscriptRowSize(row);
    }
}

const rowKeysCache = new WeakMap<TranscriptRenderRow, readonly string[]>();

function getRowKeys(row: TranscriptRenderRow): readonly string[] {
    const cached = rowKeysCache.get(row);
    if (cached) {
        return cached;
    }
    const keys = [row.id, ...getEntryItems(row).map(getTranscriptItemKey)];
    rowKeysCache.set(row, keys);
    return keys;
}

function getEntryItems(row: TranscriptRenderRow) {
    if (row.kind !== 'entry') {
        return [];
    }
    return row.entry.kind === 'turn' ? row.entry.items : [row.entry.item];
}
