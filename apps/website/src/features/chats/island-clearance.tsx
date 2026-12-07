import * as React from 'react';

interface Box {
    bottom: number;
    left: number;
    right: number;
    top: number;
}

interface Shift {
    x: number;
    y: number;
}

const textSelector = [
    '.transcript-turn-name',
    '.transcript-reply-quote__caption',
    '.transcript-reply-quote__excerpt',
    '.chat-message__content',
    '[data-testid="message-cause-line"]',
    '.reaction-pile',
    '[data-slot="task-origin-previews"] > *',
    '[data-task-run-lead] [data-run-phase]',
].join(', ');
const settled: Shift = { x: 0, y: 0 };
const gap = 6;

export function IslandFrame({ children }: { children: React.ReactNode }) {
    const ref = React.useRef<HTMLDivElement | null>(null);
    const shiftRef = React.useRef(settled);
    const [shift, setShift] = React.useState(settled);

    React.useLayoutEffect(() => {
        const frame = ref.current;

        if (typeof ResizeObserver === 'undefined' || !frame) {
            return;
        }

        const turn = frame.closest<HTMLElement>('.chat-transcript-turn');
        const row = frame.closest<HTMLElement>('.transcript-bubble-row');

        if (!(turn && row)) {
            shiftRef.current = settled;
            setShift(settled);
            return;
        }

        const measure = () => {
            const next = clearText(frame, turn, shiftRef.current);
            shiftRef.current = next;
            setShift(next);
        };
        const observer = new ResizeObserver(measure);
        observer.observe(row);
        observer.observe(turn);
        measure();

        return () => observer.disconnect();
    }, []);

    return (
        <div
            className="transcript-bubble-row__island"
            ref={ref}
            style={
                shift.x || shift.y
                    ? ({
                          '--island-shift-x': `${shift.x}px`,
                          '--island-shift-y': `${shift.y}px`,
                      } as React.CSSProperties)
                    : undefined
            }
        >
            {children}
        </div>
    );
}

function clearText(frame: HTMLElement, turn: HTMLElement, current: Shift) {
    const bar = frame.querySelector('[data-turn-actions]');

    if (!(bar instanceof HTMLElement)) {
        return settled;
    }

    const rect = bar.getBoundingClientRect();
    const base = {
        bottom: rect.bottom - current.y,
        left: rect.left - current.x,
        right: rect.right - current.x,
        top: rect.top - current.y,
    };
    const bounds = turn.getBoundingClientRect();
    const obstacles = textBoxes(turn);
    const fits = (x: number) =>
        base.left + x >= bounds.left &&
        base.right + x <= bounds.right &&
        !obstacles.some((box) => overlaps(moved(base, x, 0), box));
    const candidates = [
        0,
        bounds.left - base.left,
        ...obstacles.flatMap((box) => [box.right + gap - base.left, box.left - gap - base.right]),
    ].sort((a, b) => Math.abs(a) - Math.abs(b));
    const x = candidates.find(fits);

    if (x !== undefined) {
        return x === current.x && current.y === 0 ? current : { x, y: 0 };
    }

    const clampX = Math.max(0, bounds.left - base.left);
    const blocking = obstacles.filter((box) => overlaps(moved(base, clampX, 0), box));
    const y = Math.max(0, ...blocking.map((box) => box.bottom + 2 - base.top));

    return { x: clampX, y };
}

function textBoxes(turn: HTMLElement) {
    const previous = turn.closest('[data-slot="message-scroller-item"]')?.previousElementSibling;
    const scopes = previous ? [turn, previous] : [turn];

    return scopes
        .flatMap((scope) => [...scope.querySelectorAll<HTMLElement>(textSelector)])
        .map((element) => element.getBoundingClientRect())
        .filter((box) => box.width > 0 && box.height > 0);
}

function moved(box: Box, x: number, y: number) {
    return { bottom: box.bottom + y, left: box.left + x, right: box.right + x, top: box.top + y };
}

function overlaps(a: Box, b: Box) {
    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}
