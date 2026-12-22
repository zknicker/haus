import * as React from 'react';
import { useLocation } from 'react-router-dom';
import { useLoadedModule } from '../../lib/loaded-module.ts';
import { serverRouteModules } from './server-route-modules.ts';

export const DeferredSettingsSectionRoute = settingsRoute('SettingsSectionRoute');
export const DeferredSettingsHumanRoute = settingsRoute('SettingsHumanRoute');
export const DeferredSettingsConnectionRoute = settingsRoute('SettingsConnectionRoute');
export const DeferredSettingsProjectRoute = settingsRoute('SettingsProjectRoute');
export const DeferredSettingsDeviceRoute = settingsRoute('SettingsDeviceRoute');

function settingsRoute(exportName: keyof typeof import('./settings-route.tsx')) {
    return function DeferredSettingsRoute() {
        const { pathname } = useLocation();
        const settings = useLoadedModule(serverRouteModules.settingsSection);
        if (!settings) {
            return <div aria-busy="true" />;
        }
        return React.createElement(settings[exportName], { key: pathname });
    };
}
