import * as React from 'react';
import { createPath, useLocation } from 'react-router-dom';
import { resolveActiveSection } from '../../routes/app/server-route-state.ts';

export function useSettingsReturn(slug: string, fallback: string) {
    const location = useLocation();
    const outside =
        resolveActiveSection(location.pathname, slug) === 'settings' ? null : createPath(location);
    const [last, setLast] = React.useState({ route: outside, slug });
    if (last.slug !== slug || (outside && outside !== last.route)) {
        setLast({ route: outside, slug });
    }
    return last.route ?? fallback;
}
