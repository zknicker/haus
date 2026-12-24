import type { LiveSize } from '@haus/api';

type Pixels = Pick<LiveSize, 'height' | 'width'>;

const maxFramePixels = 4_500_000;
const settleMs = 250;

export function createPageSize(input: {
    dispatch: (method: string, params: Record<string, unknown>) => void;
    displayScale: number;
    refresh: () => void;
    signal: AbortSignal;
    size: LiveSize;
}) {
    let frameScale = 1;
    let isAwaitingFrame = false;
    let isOpening = true;
    let isShown = false;
    let latest: LiveSize | null = null;
    let page: Pixels = input.size;
    let settling: ReturnType<typeof setTimeout> | undefined;
    let view: Pixels = input.size;

    function apply({ height, scale, width }: LiveSize) {
        frameScale = Math.min(scale, Math.sqrt(maxFramePixels / (width * height)));
        const zoom = frameScale / input.displayScale;
        page = { height, width };
        view = { height: Math.ceil(height * zoom), width: Math.ceil(width * zoom) };
        isAwaitingFrame = true;
        isShown = false;
        latest = null;
        input.dispatch('Emulation.setVisibleSize', view);
        input.dispatch('Emulation.setDeviceMetricsOverride', {
            deviceScaleFactor: scale,
            dontSetVisibleSize: true,
            height,
            mobile: false,
            scale: zoom,
            width,
        });
        settle(settleMs);
    }

    function settle(waitMs: number) {
        clearTimeout(settling);
        settling = setTimeout(() => {
            isAwaitingFrame = false;
            isOpening = false;
            if (latest) {
                apply(latest);
                return;
            }
            input.refresh();
            if (!isShown) {
                settle(waitMs * 2);
            }
        }, waitMs);
        settling.unref();
    }

    function fits(viewed: Pixels, image: Pixels) {
        return (['height', 'width'] as const).every(
            (side) =>
                viewed[side] === view[side] &&
                Math.abs(image[side] - view[side] * input.displayScale) <= 2
        );
    }

    input.signal.addEventListener('abort', () => clearTimeout(settling), { once: true });
    apply(input.size);
    return {
        frameArrived: (viewed: Pixels, image: Pixels) => {
            isAwaitingFrame = false;
            isShown = fits(viewed, image);
            isOpening &&= !isShown;
            const cssSize = isShown
                ? page
                : {
                      height: Math.round(image.height / frameScale),
                      width: Math.round(image.width / frameScale),
                  };
            if (latest) {
                apply(latest);
            }
            return isOpening ? null : cssSize;
        },
        resize: (size: LiveSize) => {
            if (isAwaitingFrame) {
                latest = size;
            } else {
                apply(size);
            }
        },
    };
}
