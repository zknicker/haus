import type { LiveEvent } from '@haus/api';
import { h264Codec } from 'screen-relay/protocol';

type Frame = Extract<LiveEvent, { kind: 'frame' }>;
function bytesOf(data: string) {
    const binary = atob(data);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
        bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
}

export function screenPainter(
    canvas: HTMLCanvasElement,
    onPaint: (origin: string) => void,
    fail: () => void
) {
    const context = canvas.getContext('2d', { alpha: false });
    let decoder: VideoDecoder | undefined;
    let configured = '';
    let closed = false;
    let queued: Frame | null = null;
    let decoding = false;
    let stamp = 0;
    function paint(image: ImageBitmap | VideoFrame, width: number, height: number, origin = '') {
        try {
            if (closed) {
                return;
            }
            if (!context) {
                fail();
                return;
            }
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
            }
            context.drawImage(image, 0, 0, width, height);
            onPaint(origin);
        } finally {
            image.close();
        }
    }
    async function jpeg() {
        decoding = true;
        while (queued && !closed) {
            const frame = queued;
            queued = null;
            const image = await createImageBitmap(
                new Blob([bytesOf(frame.data)], { type: 'image/jpeg' })
            );
            paint(image, image.width, image.height, frame.origin);
        }
        decoding = false;
    }
    return {
        push(frame: Frame) {
            if (closed) {
                return;
            }
            if (frame.format === 'jpeg') {
                queued = frame;
                if (!decoding) {
                    void jpeg().catch(fail);
                }
                return;
            }
            const data = bytesOf(frame.data);
            const size = `${frame.width}x${frame.height}`;
            if (frame.format === 'key' && size !== configured) {
                decoder ??= new VideoDecoder({
                    output: (image) => paint(image, image.displayWidth, image.displayHeight),
                    error: fail,
                });
                decoder.configure({ codec: h264Codec(data), optimizeForLatency: true });
                configured = size;
            }
            if (!decoder) {
                return;
            }
            if (decoder.decodeQueueSize > 48) {
                fail();
                return;
            }
            decoder.decode(
                new EncodedVideoChunk({ type: frame.format, timestamp: ++stamp * 50000, data })
            );
        },
        stop() {
            closed = true;
            queued = null;
            if (decoder && decoder.state !== 'closed') {
                decoder.close();
            }
            context?.clearRect(0, 0, canvas.width, canvas.height);
        },
    };
}
