import { Outlet, useLocation, useOutletContext } from 'react-router-dom';
import type { ServerContextValue } from '../../features/servers/server-context.ts';
import { settingsPageLabel } from '../../features/settings/layout/navigation.ts';
import { SettingsContentFrame } from '../../features/settings/layout/page.tsx';
import { SettingsBreadcrumb } from '../../features/settings/layout/settings-breadcrumb.tsx';
import { useWindowTitle } from '../../hooks/shell/use-window-title.ts';
import { resolveSettingsSection } from './server-route-state.ts';

export function ServerSettingsPage() {
    const context = useOutletContext<ServerContextValue>();
    const location = useLocation();
    const section = resolveSettingsSection(location.pathname, context.server.slug);
    useWindowTitle(settingsPageLabel(section) ?? 'Settings');
    const isFullContentRoute =
        location.pathname.endsWith('/settings/skills') ||
        /\/settings\/computers\/[^/]+$/u.test(location.pathname);

    return (
        <>
            <SettingsBreadcrumb
                pathname={location.pathname}
                section={section}
                serverId={context.server.id}
                slug={context.server.slug}
            />
            <SettingsContentFrame isFullContentRoute={isFullContentRoute}>
                <Outlet context={context} />
            </SettingsContentFrame>
        </>
    );
}
