import type { TranscriptEntry, TranscriptItem } from './chat-transcript-model.ts';
import type { TranscriptRenderRow } from './chat-transcript-row-model.ts';
import { createTranscriptRenderWindow } from './transcript-render-window.ts';

export const budget = 300;
export const end = { kind: 'end' } as const;

function open() {
    const rows = turns(1, 20);
    const [row] = rows;
    if (!row) {
        throw new Error('Missing first transcript row');
    }
    const renderWindow = createTranscriptRenderWindow();
    renderWindow.admit(rows, end, budget);
    const element = document.querySelector<HTMLElement>('#transcript-placeholder');
    const viewport = element?.closest<HTMLElement>('[data-slot="message-scroller-viewport"]');
    if (!(element && viewport)) {
        throw new Error('Missing transcript observer fixture');
    }
    renderWindow.subscribe(() => {
        const notifications = Number(element.dataset.notifications ?? 0) + 1;
        element.dataset.notifications = String(notifications);
        element.dataset.rendered = String(renderWindow.isRendered(row));
    });
    renderWindow.observe(element, row);
    return {
        connect: () => renderWindow.connect(),
        disconnect: () => renderWindow.disconnect(),
        scrollNear: () => {
            viewport.scrollTop = 750;
        },
        scrollIntoView: () => {
            viewport.scrollTop = 940;
        },
        rendered: () => renderWindow.isRendered(row),
    };
}

const transcriptWindowFixture = {
    budget,
    createTranscriptRenderWindow,
    divider,
    end,
    open,
    renderedIds,
    turn,
    turns,
};

declare global {
    interface Window {
        transcriptWindowFixture: typeof transcriptWindowFixture;
        transcriptObservation?: ReturnType<typeof open>;
    }
}

if (typeof window !== 'undefined') {
    window.transcriptWindowFixture = transcriptWindowFixture;
}

export function renderedIds(
    renderWindow: ReturnType<typeof createTranscriptRenderWindow>,
    rows: readonly TranscriptRenderRow[]
) {
    return rows
        .filter((row) => row.kind === 'entry' && renderWindow.isRendered(row))
        .map((row) => row.id);
}

export function turns(first: number, last: number) {
    return Array.from({ length: last - first + 1 }, (_, index) => {
        const id = `m${first + index}`;
        return turn(id, [id]);
    });
}

export function turn(id: string, messageIds: string[]) {
    const entry = {
        actor: { id: 'usr_demo', kind: 'profile', name: 'Demo' },
        id,
        items: messageIds.map(messageItem),
        key: id,
        kind: 'turn',
        participant: 'user',
        responseId: null,
        continuesPrevious: false,
        timestamp: null,
    } as TranscriptEntry;
    return {
        entry,
        answersPrevious: false,
        followsAuthor: false,
        sharesQuote: false,
        id,
        kind: 'entry',
        sessionNotice: null,
        turnStartedAt: null,
    } satisfies TranscriptRenderRow;
}

export function divider(id: string) {
    return { id, kind: 'dayDivider', label: id } satisfies TranscriptRenderRow;
}

function messageItem(id: string) {
    return {
        kind: 'row',
        row: { id: `${id}-message`, kind: 'message', message: { id: `${id}-message` } },
    } as TranscriptItem;
}
