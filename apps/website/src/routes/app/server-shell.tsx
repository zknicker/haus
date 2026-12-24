import type { Chat } from '@haus/api';
import { AppLayout, useSidebar } from '@heroui-pro/react';
import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { AppShell } from '../../components/ui/app-shell.tsx';
import { AgentAvatarTheme } from '../../features/agents/agent-avatar-theme.tsx';
import { CapyAccountMenu } from '../../features/capy-shell/capy-account-menu.tsx';
import { CapyShellKeys } from '../../features/capy-shell/capy-shell-keys.tsx';
import { CapySidebarHeader } from '../../features/capy-shell/capy-sidebar-header.tsx';
import { CapySidebarNav } from '../../features/capy-shell/capy-sidebar-nav.tsx';
import { CapySidebar } from '../../features/capy-shell/capy-sidebar.tsx';
import { CaptainProfileHost } from '../../features/members/agent-profile/captain-profile-host.tsx';
import { AgentLifecycleProvider } from '../../features/servers/agent-lifecycle.tsx';
import { readLastChatId, rememberLastChatId } from '../../features/servers/server-choice.ts';
import { ServerRealtimeListeners } from '../../features/servers/server-realtime-listeners.tsx';
import { serverRoute } from '../../features/servers/server-routes.ts';
import { CommandMenu } from '../../features/shell/server-command-menu.tsx';
import { SettingsSidebar } from '../../features/shell/settings-sidebar.tsx';
import { ShellSidebar, ShellSidebarPage } from '../../features/shell/shell-sidebar.tsx';
import { useSettingsReturn } from '../../features/shell/use-settings-return.ts';
import { HausUpdateFooterContainer } from '../../features/updates/haus-update-footer-container.tsx';
import { AgentActivityProvider } from '../../hooks/agents/use-current-agent-activity.tsx';
import { SyncHumanIdentity } from '../../hooks/servers/sync-human-identity.tsx';
import { useChatListSelection } from '../../hooks/servers/use-chats.ts';
import { SidebarNavigateProvider } from '../../hooks/shell/sidebar-navigate.tsx';
import {
    setAppSidebarOpen,
    useDesktopSidebarToggle,
} from '../../hooks/shell/use-app-sidebar-open.ts';
import { useAppSidebarWidth } from '../../hooks/shell/use-app-sidebar-width.ts';
import { useIsDesktopApp } from '../../hooks/shell/use-is-desktop-app.ts';
import { useSettingsOpener } from '../../hooks/shell/use-settings-opener.ts';
import { useStableNavigate } from '../../hooks/shell/use-stable-navigate.ts';
import type { ServerDetail } from '../../lib/haus-server.tsx';
import { cn } from '../../lib/utils.ts';
import { preloadServerSection } from './server-route-modules.ts';
import {
    resolveActiveSection,
    resolveChatSectionRoute,
    resolveSelectedChatId,
    resolveSettingsSection,
    resolveSidebarPage,
} from './server-route-state.ts';

interface ServerShellProps {
    main: React.ReactNode;
    server: ServerDetail;
}

export function ServerShell(props: ServerShellProps) {
    return (
        <AgentAvatarTheme serverId={props.server.id}>
            <ServerChrome {...props} />
        </AgentAvatarTheme>
    );
}

function ServerChrome({ main, server }: ServerShellProps) {
    const { slug } = server;
    const location = useLocation();
    const navigate = useStableNavigate();
    const selectedChatId = resolveSelectedChatId(location.pathname, slug);
    const active = resolveActiveSection(location.pathname, slug);
    const entryChatId = selectedChatId ?? readLastChatId(slug);
    const selectListed = React.useCallback(
        (chats: Chat[]) => chats.some((chat) => chat.id === selectedChatId),
        [selectedChatId]
    );
    const selectSectionRoute = React.useCallback(
        (chats: Chat[]) => resolveChatSectionRoute(chats, entryChatId, slug),
        [entryChatId, slug]
    );
    const selectedChatListed = useChatListSelection(server.id, selectListed);
    const chatSectionRoute =
        useChatListSelection(server.id, selectSectionRoute) ??
        resolveChatSectionRoute([], entryChatId, slug);

    React.useEffect(() => {
        if (selectedChatId && selectedChatListed) {
            rememberLastChatId(slug, selectedChatId);
        }
    }, [selectedChatId, selectedChatListed, slug]);

    const settingsSection = resolveSettingsSection(location.pathname, slug);
    const settingsReturn = useSettingsReturn(slug, chatSectionRoute);
    const canOperate = server.role === 'owner' || server.role === 'admin';
    const activeSidebarPage = resolveSidebarPage(active);
    const openSettings = useSettingsOpener(slug, navigate);
    return (
        <AppShell className="w-full">
            <ServerRealtimeListeners server={server} />
            <SyncHumanIdentity serverId={server.id} />
            <CommandMenu server={server} />
            <AgentLifecycleProvider serverId={server.id}>
                <AgentActivityProvider serverId={server.id}>
                    <CaptainProfileHost onDeleted={() => navigate(serverRoute(slug))} slug={slug} />
                    <ResizableAppLayout
                        navigate={navigate}
                        sidebar={
                            <SidebarNavigateProvider>
                                <CapyShellKeys serverId={server.id} slug={slug} />
                                <CloseSidebarSheet pathname={location.pathname} />
                                <ServerSidebar
                                    activeSidebarPage={activeSidebarPage}
                                    canOperate={canOperate}
                                    onOpenSettings={openSettings}
                                    serverId={server.id}
                                    settings={
                                        activeSidebarPage === 'settings' ? (
                                            <SettingsSidebar
                                                backRoute={settingsReturn}
                                                canOperate={canOperate}
                                                currentSection={settingsSection}
                                                slug={slug}
                                            />
                                        ) : null
                                    }
                                    slug={slug}
                                />
                            </SidebarNavigateProvider>
                        }
                    >
                        <div className="app-shell-main">{main}</div>
                    </ResizableAppLayout>
                </AgentActivityProvider>
            </AgentLifecycleProvider>
        </AppShell>
    );
}

const ServerSidebar = React.memo(function ServerSidebar({
    activeSidebarPage,
    canOperate,
    onOpenSettings,
    serverId,
    settings,
    slug,
}: {
    activeSidebarPage: ReturnType<typeof resolveSidebarPage>;
    canOperate: boolean;
    onOpenSettings: () => void;
    serverId: string;
    settings: React.ReactNode;
    slug: string;
}) {
    const desktop = useIsDesktopApp();
    return (
        <ShellSidebar
            activePage={activeSidebarPage}
            footer={
                <div className="capy-sidebar-footer">
                    <CapyAccountMenu
                        onOpenSettings={onOpenSettings}
                        onPreloadSettings={preloadSettings}
                        serverId={serverId}
                        settingsShortcut={desktop ? '⌘,' : undefined}
                    />
                    <HausUpdateFooterContainer slug={slug} />
                </div>
            }
            markHref={serverRoute(slug)}
            slug={slug}
        >
            <ShellSidebarPage
                ariaLabel="Server"
                header={
                    <>
                        <CapySidebarHeader
                            canOperate={canOperate}
                            serverId={serverId}
                            slug={slug}
                        />
                        <CapySidebarNav serverId={serverId} slug={slug} />
                    </>
                }
                value="server"
            >
                <CapySidebar key={serverId} serverId={serverId} slug={slug} />
            </ShellSidebarPage>
            <ShellSidebarPage ariaLabel="Settings" value="settings">
                {settings}
            </ShellSidebarPage>
        </ShellSidebar>
    );
});

function CloseSidebarSheet({ pathname }: { pathname: string }) {
    const { setMobileOpen } = useSidebar();
    React.useEffect(() => {
        if (pathname) {
            setMobileOpen(false);
        }
    }, [pathname, setMobileOpen]);
    return null;
}

function preloadSettings() {
    preloadServerSection('settings');
}

function ResizableAppLayout({
    children,
    navigate,
    sidebar,
}: {
    children: React.ReactNode;
    navigate: (path: string) => void;
    sidebar: React.ReactNode;
}) {
    const sidebarWidth = useAppSidebarWidth();
    const sidebarOpen = useDesktopSidebarToggle();

    return (
        <AppLayout
            className={cn(
                'h-full min-h-0 min-w-0 flex-1',
                sidebarWidth.resizing && 'app-sidebar-resizing'
            )}
            navigate={navigate}
            onSidebarOpenChange={setAppSidebarOpen}
            scrollMode="content"
            sidebar={sidebar}
            sidebarCollapsible="offcanvas"
            sidebarOpen={sidebarOpen}
            style={{ '--app-sidebar-width': `${sidebarWidth.width}px` } as React.CSSProperties}
            toggleShortcut={false}
        >
            {children}
        </AppLayout>
    );
}
