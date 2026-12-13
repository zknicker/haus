import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { readMessageNotificationsPreference } from '../../features/notifications/message-notifications-preference.ts';
import type { NotificationApi } from '../../features/notifications/message-notifier.ts';
import {
    claimNotificationLeadership,
    type NotificationLeadership,
    platformLocks,
} from '../../features/notifications/notification-leader.ts';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { useOptionalDesktopTabs } from '../desktop-tabs/desktop-tabs-context.ts';

export interface NotificationSurface {
    isBackground: () => boolean;
    isEnabled: () => boolean;
    notificationApi: NotificationApi | undefined;
    onOpen: (path: string) => void;
}

export function useNotificationSurface(serverId: string) {
    const navigate = useNavigate();
    const tabs = useOptionalDesktopTabs();
    const latest = React.useRef({ navigate, tabs });
    latest.current = { navigate, tabs };

    const leadership = React.useRef<NotificationLeadership | null>(null);
    React.useEffect(() => {
        const claimed = claimNotificationLeadership(
            `haus:message-notifier:${serverId}`,
            platformLocks()
        );
        leadership.current = claimed;
        return () => {
            claimed.release();
            leadership.current = null;
        };
    }, [serverId]);

    const [surface] = React.useState<NotificationSurface>(() => ({
        isBackground: () => document.hidden || !document.hasFocus(),
        isEnabled: () =>
            readMessageNotificationsPreference() && leadership.current?.isLeader() === true,
        notificationApi: platformNotificationApi(),
        onOpen: (path) => {
            focusWindow();
            if (latest.current.tabs) {
                latest.current.tabs.open(null, { kind: 'app', path });
            } else {
                latest.current.navigate(path);
            }
        },
    }));
    return surface;
}

function focusWindow() {
    const bridge = getDesktopBridge();
    if (bridge?.focusWindow) {
        void bridge.focusWindow();
    } else {
        window.focus();
    }
}

function platformNotificationApi() {
    return (
        typeof Notification === 'undefined'
            ? undefined
            : (Notification as unknown as NotificationApi)
    ) satisfies NotificationApi | undefined;
}
