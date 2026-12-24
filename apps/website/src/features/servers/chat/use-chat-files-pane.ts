import * as React from 'react';
import { useDesktopPageOpeners } from '../../../hooks/desktop-panes/use-desktop-page-openers.ts';
import { setChatSidePane, useChatSidePane } from '../../../hooks/pane/use-chat-side-pane.ts';

export function useChatFilesPane(chatId: string) {
    const openFilesPage = useDesktopPageOpeners()?.openFiles;
    const activeSidePane = useChatSidePane(chatId);
    const [visible, setVisible] = React.useState(false);

    const open = React.useCallback(() => {
        routeChatFilesOpen(chatId, {
            openFilesPage,
            openPanel: () => {
                setChatSidePane(chatId, 'files');
                setVisible(true);
            },
        });
    }, [chatId, openFilesPage]);
    const close = React.useCallback(() => {
        setVisible(false);
        setChatSidePane(chatId, 'artifact');
    }, [chatId]);

    return {
        close,
        open,
        visible: visible && activeSidePane === 'files',
    };
}

export function routeChatFilesOpen(
    chatId: string,
    {
        openFilesPage,
        openPanel,
    }: { openFilesPage: ((chatId: string) => void) | undefined; openPanel: () => void }
) {
    if (openFilesPage) {
        openFilesPage(chatId);
    } else {
        openPanel();
    }
}
