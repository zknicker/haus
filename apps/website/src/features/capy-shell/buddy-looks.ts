const cycleMs = 6330;
const looks = [
    { at: 380, eyes: 'translate(1.38px, -0.72px)' },
    { at: 1646, eyes: 'blink' },
    { at: 2089, eyes: 'translate(-1.25px, 0.48px)' },
    { at: 3355, eyes: 'translate(-0.47px, -0.71px)' },
    { at: 4374, eyes: 'blink' },
    { at: 4811, eyes: 'none' },
];

export function startBuddyLooks(eyes: SVGGElement, rowId: string) {
    const phase = Array.from(rowId).reduce((n, c) => (31 * n + c.charCodeAt(0)) % cycleMs, 0);
    let timer: ReturnType<typeof setTimeout>;
    const waitForNext = () => {
        const { delay, look } = nextLook(performance.now() + phase);
        timer = setTimeout(() => {
            if (isWatched()) {
                show(eyes, look.eyes);
            }
            waitForNext();
        }, delay);
    };
    waitForNext();
    return () => clearTimeout(timer);
}

export function nextLook(time: number) {
    const position = time % cycleMs;
    const later = looks.find((look) => look.at > position);
    return later
        ? { delay: later.at - position, look: later }
        : { delay: cycleMs - position + looks[0].at, look: looks[0] };
}

function show(eyes: SVGGElement, look: string) {
    if (look === 'blink') {
        eyes.firstElementChild?.animate(
            { transform: ['scaleY(1)', 'scaleY(0.19)', 'scaleY(1)'] },
            { duration: 165 }
        );
        return;
    }
    eyes.style.transform = look;
}

function isWatched() {
    return document.hasFocus() && !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}
