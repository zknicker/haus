import * as React from 'react';
import { Outlet, useParams } from 'react-router-dom';
import { ConnectionNotice } from '../../features/servers/connection-notice.tsx';
import { rememberLastServerSlug } from '../../features/servers/server-choice.ts';
import { CommandMenuProvider } from '../../features/shell/command-menu-provider.tsx';
import { ShellFrame, SidePaneProvider } from '../../features/shell/shell-side-pane.tsx';
import { TopbarProvider } from '../../features/shell/shell-topbar.tsx';
import { useWebOpenClicks } from '../../features/shell/use-web-open-clicks.ts';
import { HausUpdateProvider } from '../../features/updates/use-haus-update.ts';
import { useDesktopDockBadge } from '../../hooks/desktop/use-desktop-dock-badge.ts';
import { useChats } from '../../hooks/servers/use-chats.ts';
import { useIdleWarming } from '../../hooks/servers/use-idle-warming.ts';
import { useServer } from '../../hooks/servers/use-server.ts';
import { useUnreadCount } from '../../hooks/servers/use-unread-count.ts';
import { useShellVariantSync } from '../../hooks/shell/use-shell-variant.ts';
import { useUnfocusableAppMain } from '../../hooks/shell/use-unfocusable-app-main.ts';
import { useActiveTasks } from '../../hooks/tasks/use-active-task.ts';
import { isElectronDesktopApp } from '../../lib/desktop-bridge.ts';
import type { ServerDetail } from '../../lib/haus-server.tsx';
import { DesktopServerLayout } from './desktop-server-layout.tsx';
import { preloadServerRoutes } from './server-route-modules.ts';
import { ServerShell } from './server-shell.tsx';

export function ServerLayout() {
    const { slug = '' } = useParams();
    const server = useServer(slug);
    const currentServerSlug = server.data?.slug;

    useUnfocusableAppMain();
    const topbarInWindow = useShellVariantSync() !== null;

    React.useEffect(() => {
        if (currentServerSlug === slug) {
            rememberLastServerSlug(slug);
        }
    }, [currentServerSlug, slug]);

    React.useEffect(() => {
        if (!currentServerSlug) {
            return;
        }
        if (typeof window.requestIdleCallback === 'function') {
            const idleId = window.requestIdleCallback(preloadServerRoutes, { timeout: 1500 });
            return () => window.cancelIdleCallback(idleId);
        }

        const timeoutId = window.setTimeout(preloadServerRoutes, 250);
        return () => window.clearTimeout(timeoutId);
    }, [currentServerSlug]);

    if (!server.data) {
        return null;
    }

    const canOperate = server.data.role === 'owner' || server.data.role === 'admin';
    return (
        <HausUpdateProvider canOperate={canOperate} serverId={server.data.id}>
            <ChatListEffects role={server.data.role} serverId={server.data.id} />
            <TopbarProvider>
                <CommandMenuProvider>
                    {isElectronDesktopApp() ? (
                        <DesktopServerLayout
                            server={server.data}
                            serverError={Boolean(server.error)}
                        />
                    ) : (
                        <WebServerLayout
                            server={server.data}
                            serverError={Boolean(server.error)}
                            topbarInWindow={topbarInWindow}
                        />
                    )}
                </CommandMenuProvider>
            </TopbarProvider>
        </HausUpdateProvider>
    );
}

function WebServerLayout({
    server,
    serverError,
    topbarInWindow,
}: {
    server: ServerDetail;
    serverError: boolean;
    topbarInWindow: boolean;
}) {
    useWebOpenClicks();
    return (
        <ServerShell
            main={
                <div className="flex min-h-0 min-w-0 flex-1">
                    <SidePaneProvider>
                        <ShellFrame>
                            <ConnectionNotice serverError={serverError} serverId={server.id} />
                            <Outlet context={{ server }} />
                        </ShellFrame>
                    </SidePaneProvider>
                </div>
            }
            server={server}
            topbarInWindow={topbarInWindow}
        />
    );
}

function ChatListEffects({ role, serverId }: { role: ServerDetail['role']; serverId: string }) {
    useDesktopDockBadge(useUnreadCount(serverId).count);
    return <IdleWarming key={`${serverId}:${role}`} role={role} serverId={serverId} />;
}

function IdleWarming({ role, serverId }: { role: ServerDetail['role']; serverId: string }) {
    const chats = useChats(serverId).data;
    const tasks = useActiveTasks(serverId).data;
    const isOwner = role === 'owner';
    useIdleWarming({ canOperate: isOwner || role === 'admin', chats, isOwner, serverId, tasks });
    return null;
}
