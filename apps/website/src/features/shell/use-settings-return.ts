import * as React from 'react';
import { createPath, useLocation } from 'react-router-dom';
import { resolveActiveSection } from '../../routes/app/server-route-state.ts';

export function useSettingsReturn(slug: string, fallback: string) {
    const location = useLocation();
    const outside =
        resolveActiveSection(location.pathname, slug) === 'settings' ? null : createPath(location);
    const [route, setRoute] = React.useState(outside);
    if (outside && outside !== route) {
        setRoute(outside);
    }
    return route ?? fallback;
}
