import { type FrameMode, startFrameLoop } from './frame-loop.ts';

const frames: [number, FrameMode][] = [];
let loop: ReturnType<typeof startFrameLoop> | undefined;
let burst = false;
let ready = true;
const rooflineFrameFixture = {
    blur() {
        document.documentElement.classList.add('window-blurred');
        window.dispatchEvent(new Event('blur'));
    },
    displayRate(value: boolean) {
        burst = value;
    },
    drawn: () => frames,
    ready() {
        ready = true;
        loop?.wake();
    },
    start(options: { displayRate?: boolean; ready?: boolean } = {}) {
        const target = document.querySelector('#roofline');
        if (!target) {
            throw new Error('Missing roofline fixture element');
        }
        ready = options.ready ?? true;
        burst = options.displayRate ?? false;
        document.documentElement.classList.add('macos-electron');
        loop = startFrameLoop(target, (time, mode) => frames.push([time, mode]), {
            displayRate: () => burst,
            ready: () => ready,
        });
        return new Promise<void>((resolve) => {
            const initialIntersection = new IntersectionObserver(() => {
                initialIntersection.disconnect();
                resolve();
            });
            initialIntersection.observe(target);
        });
    },
    stop: () => loop?.stop(),
    wake: () => loop?.wake(),
};

declare global {
    interface Window {
        rooflineFrameFixture: typeof rooflineFrameFixture;
    }
}

window.rooflineFrameFixture = rooflineFrameFixture;
