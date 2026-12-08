import { visualSizeMessageType } from '@haus/api/widgets/visual/frame';
import * as React from 'react';
import { visualHeightCache, visualIdentity } from './visual-height-cache.ts';

export function useVisualContentHeight({
    containerRef,
    frameRef,
    html,
    streaming,
}: {
    containerRef: React.RefObject<HTMLElement | null>;
    frameRef: React.RefObject<HTMLIFrameElement | null>;
    html: string;
    streaming: boolean;
}): number | null {
    const identity = React.useMemo(
        () => (streaming ? null : visualIdentity(html)),
        [html, streaming]
    );
    const width = useMountWidth(containerRef);
    const reported = useReportedContentHeight(frameRef, (height) => {
        const currentWidth = containerRef.current?.clientWidth ?? 0;
        if (identity !== null && currentWidth > 0) {
            visualHeightCache.record(identity, currentWidth, height);
        }
    });

    if (reported !== null) {
        return reported;
    }
    return identity === null ? null : visualHeightCache.read(identity, width);
}

function useMountWidth(containerRef: React.RefObject<HTMLElement | null>) {
    const [width, setWidth] = React.useState<number | null>(null);

    React.useLayoutEffect(() => {
        const measured = containerRef.current?.clientWidth ?? 0;
        if (measured > 0) {
            setWidth(measured);
        }
    }, [containerRef]);

    return width;
}

function useReportedContentHeight(
    frameRef: React.RefObject<HTMLIFrameElement | null>,
    onReport: (height: number) => void
) {
    const [height, setHeight] = React.useState<number | null>(null);
    const onReportRef = React.useRef(onReport);
    React.useLayoutEffect(() => {
        onReportRef.current = onReport;
    });

    React.useEffect(() => {
        function onMessage(event: MessageEvent) {
            if (!frameRef.current || event.source !== frameRef.current.contentWindow) {
                return;
            }
            const data = event.data as { height?: unknown; type?: unknown } | null;
            if (data?.type !== visualSizeMessageType || typeof data.height !== 'number') {
                return;
            }
            if (Number.isFinite(data.height) && data.height > 0) {
                setHeight(data.height);
                onReportRef.current(data.height);
            }
        }

        window.addEventListener('message', onMessage);
        return () => window.removeEventListener('message', onMessage);
    }, [frameRef]);

    return height;
}
