import { Resizable } from '@heroui-pro/react/resizable';
import { useDesktopPanesSelector } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import {
    beginDesktopPointerDrag,
    setPrimaryPaneShare,
    usePrimaryPaneShare,
} from './desktop-pane-drag.ts';
import { DesktopPaneFrame } from './desktop-pane-frame.tsx';

const paneMinSize = '420px';

export function DesktopPanes() {
    const share = usePrimaryPaneShare();
    const primaryFrame = useDesktopPanesSelector((state) => state.primary.frameId);
    const secondaryFrame = useDesktopPanesSelector((state) => state.secondary?.frameId ?? null);
    const split = secondaryFrame !== null;
    return (
        <Resizable
            className="desktop-pane-group"
            onLayoutChange={(layout) => {
                const primary = layout.primary;
                if (split && primary !== undefined) {
                    setPrimaryPaneShare(primary);
                }
            }}
            onPointerDownCapture={(event) => {
                if ((event.target as Element).closest('[data-slot="resizable-handle"]')) {
                    beginDesktopPointerDrag();
                }
            }}
        >
            {[
                <Resizable.Panel
                    defaultSize={split ? share : 100}
                    id="primary"
                    key={primaryFrame}
                    minSize={split ? paneMinSize : undefined}
                >
                    <DesktopPaneFrame pane="primary" />
                </Resizable.Panel>,
                split ? (
                    <Resizable.Handle
                        aria-label="Resize panes"
                        className="desktop-pane-divider"
                        key="divider"
                    />
                ) : null,
                split ? (
                    <Resizable.Panel
                        defaultSize={100 - share}
                        id="secondary"
                        key={secondaryFrame}
                        minSize={paneMinSize}
                    >
                        <DesktopPaneFrame pane="secondary" />
                    </Resizable.Panel>
                ) : null,
            ]}
        </Resizable>
    );
}
