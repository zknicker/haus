import type { TabLocation } from '../../hooks/desktop-tabs/desktop-tabs-model.ts';
import { appLink } from '../servers/server-routes.ts';

export function tabLink(location: TabLocation, appOrigin?: string): string | null {
    switch (location.kind) {
        case 'browser':
            return location.url;
        case 'app':
            return appLink(location.path, appOrigin);
        case 'newTab':
            return null;
    }
}
