import { CloseButton, Kbd, Tooltip } from '@heroui/react';
import { useDesktopPaneCommands } from '../../hooks/desktop-panes/desktop-panes-context.ts';

export function ClosePaneButton() {
    const { close } = useDesktopPaneCommands();
    return (
        <Tooltip>
            <CloseButton aria-label="Close right side" onPress={() => close('secondary')} />
            <Tooltip.Content placement="bottom">
                Close
                <Kbd>⌘W</Kbd>
            </Tooltip.Content>
        </Tooltip>
    );
}
