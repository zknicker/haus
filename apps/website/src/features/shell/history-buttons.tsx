import { Toolbar } from '@heroui/react';
import { ArrowLeft01Icon, ArrowRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useDesktopTabsSelector } from '../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { usePaneHistory } from '../../hooks/desktop-tabs/use-pane-history.ts';
import { useWebHistory } from '../../hooks/shell/use-web-history.ts';
import { PageToolbarButton } from './page-toolbar.tsx';

interface History {
    back: () => void;
    canGoBack: boolean;
    canGoForward: boolean;
    forward: () => void;
}

export function WebHistoryButtons() {
    return <HistoryButtons history={useWebHistory()} />;
}

export function WindowHistoryButtons() {
    const pane = useDesktopTabsSelector((state) => state.focusedPane);
    return <HistoryButtons history={usePaneHistory(pane)} />;
}

const HistoryButtons = React.memo(function HistoryButtons({ history }: { history: History }) {
    const mac = isMac();
    return (
        <Toolbar aria-label="History" className="shell-history shrink-0">
            <PageToolbarButton
                icon={<Icon icon={ArrowLeft01Icon} size={16} />}
                isDisabled={!history.canGoBack}
                label="Back"
                onPress={history.back}
                shortcut={mac ? '⌘[' : undefined}
            />
            <PageToolbarButton
                icon={<Icon icon={ArrowRight01Icon} size={16} />}
                isDisabled={!history.canGoForward}
                label="Forward"
                onPress={history.forward}
                shortcut={mac ? '⌘]' : undefined}
            />
        </Toolbar>
    );
});

function isMac() {
    return typeof navigator !== 'undefined' && /Mac/u.test(navigator.platform);
}
