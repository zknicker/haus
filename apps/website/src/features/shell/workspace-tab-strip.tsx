import { Button, Tooltip } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { useDesktopTabs } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import type { PaneSide } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { openNewTabPage } from '../../hooks/desktop-tabs/use-desktop-tab-shortcuts.ts';
import { TabRowPanelToggle } from '../agent-panel/tab-row-panel-toggle.tsx';
import { SortableTabList } from './sortable-tab-list.tsx';

export function WorkspaceTabStrip({ label, pane }: { label: string; pane: PaneSide }) {
    const tabs = useDesktopTabs();
    const focusRow = () => tabs.focusPane(pane);
    const split = tabs.state.secondary !== null;
    return (
        <div
            className="workspace-tabs"
            data-focused={(split && tabs.state.focusedPane === pane) || undefined}
            data-pane={pane}
            data-tab-row={pane}
            onFocusCapture={focusRow}
            onPointerDownCapture={focusRow}
        >
            <SortableTabList label={label} pane={pane} />
            <span className="workspace-new-tab">
                <Tooltip>
                    <Button
                        aria-label="New tab"
                        isIconOnly
                        onPress={() => openNewTabPage(tabs)}
                        size="sm"
                        variant="ghost"
                    >
                        <Icon aria-hidden="true" icon={Add01Icon} size={16} />
                    </Button>
                    <Tooltip.Content>New tab</Tooltip.Content>
                </Tooltip>
            </span>
            <TabRowPanelToggle pane={pane} />
        </div>
    );
}
