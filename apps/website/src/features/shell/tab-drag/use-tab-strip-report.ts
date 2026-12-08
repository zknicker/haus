import * as React from 'react';
import { getDesktopBridge } from '../../../lib/desktop-bridge.ts';

export function useTabStripReport(
    band: React.RefObject<HTMLElement | null>,
    serverId: string
): () => void {
    const report = React.useCallback(() => {
        const element = band.current;
        if (!element) {
            return;
        }
        const { height, width, x, y } = element.getBoundingClientRect();
        void getDesktopBridge()
            ?.tabStripReport?.({ rect: { height, width, x, y }, serverId })
            .catch(() => undefined);
    }, [band, serverId]);
    React.useEffect(() => {
        const element = band.current;
        const bridge = getDesktopBridge();
        if (!(element && bridge?.tabStripReport)) {
            return;
        }
        report();
        const observer = new ResizeObserver(report);
        observer.observe(element);
        window.addEventListener('resize', report);
        return () => {
            observer.disconnect();
            window.removeEventListener('resize', report);
            void bridge.tabStripReport?.(null).catch(() => undefined);
        };
    }, [band, report]);
    return report;
}
