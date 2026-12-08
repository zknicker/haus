import type { ReactNode } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import { appRoutes } from '../../../lib/app-routes.ts';
import { useLayoutContext } from '../../shell/use-layout-context.ts';

export function SettingsLayout() {
    const layoutContext = useLayoutContext();
    const location = useLocation();
    const isFullContentRoute = location.pathname === appRoutes.settingsSkills;

    return (
        <SettingsContentFrame isFullContentRoute={isFullContentRoute}>
            <Outlet context={layoutContext} />
        </SettingsContentFrame>
    );
}

export function SettingsContentFrame({
    children,
    isFullContentRoute = false,
}: {
    children: ReactNode;
    isFullContentRoute?: boolean;
}) {
    return (
        <section
            className={
                isFullContentRoute
                    ? 'settings-frame flex min-h-0 flex-1 flex-col overflow-hidden'
                    : 'settings-frame flex min-h-0 flex-1 flex-col overflow-y-scroll [scrollbar-gutter:stable]'
            }
        >
            <div className={isFullContentRoute ? 'h-full min-h-0 w-full flex-1' : 'w-full'}>
                {children}
            </div>
        </section>
    );
}
