export const frameMs = 80;
export const clockStart = 600;

export type FrameMode = 'running' | 'held' | 'still';

export interface FrameLoop {
    stop(): void;
    wake(): void;
}

export interface FrameGates {
    displayRate: () => boolean;
    ready: () => boolean;
}

export function startFrameLoop(
    target: Element,
    draw: (time: number, mode: FrameMode) => void,
    { displayRate, ready }: FrameGates
) {
    const root = document.documentElement;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
    let onScreen = true;
    let clock = clockStart;
    let lastTick = 0;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let frame = 0;

    const blurred = () =>
        root.classList.contains('macos-electron')
            ? root.classList.contains('window-blurred')
            : !document.hasFocus();
    const drawable = () => onScreen && !document.hidden && ready();
    const animating = () => drawable() && !reducedMotion.matches && !blurred();

    const tick = (now: number) => {
        frame = 0;
        if (!drawable()) {
            lastTick = 0;
            return;
        }
        const running = animating();
        if (running) {
            clock += lastTick === 0 ? 0 : Math.min(now - lastTick, 250) / 1000;
            lastTick = now;
        } else {
            lastTick = 0;
        }
        if (reducedMotion.matches) {
            draw(clockStart, 'still');
        } else {
            draw(clock, running ? 'running' : 'held');
        }
        if (!animating()) {
            return;
        }
        if (displayRate()) {
            request();
        } else {
            timer = setTimeout(request, Math.max(0, frameMs - (performance.now() - now)));
        }
    };
    function request() {
        timer = undefined;
        frame ||= requestAnimationFrame(tick);
    }
    const wake = () => {
        clearTimeout(timer);
        timer = undefined;
        request();
    };

    const intersectionObserver = new IntersectionObserver((entries) => {
        onScreen = entries.at(-1)?.isIntersecting ?? onScreen;
        wake();
    });
    const classObserver = new MutationObserver(wake);
    intersectionObserver.observe(target);
    classObserver.observe(root, { attributeFilter: ['class'] });
    document.addEventListener('visibilitychange', wake);
    window.addEventListener('focus', wake);
    window.addEventListener('blur', wake);
    reducedMotion.addEventListener('change', wake);
    wake();

    return {
        stop() {
            clearTimeout(timer);
            cancelAnimationFrame(frame);
            intersectionObserver.disconnect();
            classObserver.disconnect();
            document.removeEventListener('visibilitychange', wake);
            window.removeEventListener('focus', wake);
            window.removeEventListener('blur', wake);
            reducedMotion.removeEventListener('change', wake);
        },
        wake,
    } satisfies FrameLoop;
}
