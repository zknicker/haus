import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { WindowHistoryButtons } from './history-buttons.tsx';
import { SidebarToggleButton } from './sidebar-toggle-button.tsx';

export function WindowControls() {
    return (
        <div className="window-controls app-shell-band">
            <TooltipGroup placement="bottom">
                <SidebarToggleButton />
                <WindowHistoryButtons />
            </TooltipGroup>
        </div>
    );
}
