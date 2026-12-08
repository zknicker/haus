import { useEffect } from 'react';
import type { AppIcon } from '../../lib/color-themes.ts';
import { getDesktopBridge, type HausDesktopBridge } from '../../lib/desktop-bridge.ts';
import { useColorThemeDefinition } from './use-color-theme.ts';

export function useThemeAppIcon() {
    const { appIcon } = useColorThemeDefinition();

    useEffect(() => {
        applyThemeFavicons(document.querySelectorAll<HTMLLinkElement>(FAVICON_LINKS), appIcon);
    }, [appIcon]);

    useEffect(() => {
        void syncDesktopAppIcon(getDesktopBridge(), appIcon);
    }, [appIcon]);
}

export function syncDesktopAppIcon(
    bridge: Pick<HausDesktopBridge, 'setAppIcon'> | null,
    icon: AppIcon
): Promise<void> | undefined {
    return bridge?.setAppIcon?.(icon);
}

export function faviconDir(icon: AppIcon): string {
    return FAVICON_DIRS[icon];
}

export function themeFaviconHref(originalHref: string, icon: AppIcon): string {
    const dir = faviconDir(icon);
    return dir ? originalHref.replace(/[^/]*$/, (file) => `${dir}/${file}`) : originalHref;
}

export function applyThemeFavicons(links: Iterable<FaviconLink>, icon: AppIcon) {
    for (const link of links) {
        const original = link.dataset.hausFavicon ?? link.getAttribute('href');
        if (!original) {
            continue;
        }
        link.dataset.hausFavicon = original;
        const href = themeFaviconHref(original, icon);
        if (link.getAttribute('href') !== href) {
            link.setAttribute('href', href);
        }
    }
}

export type FaviconLink = Pick<HTMLLinkElement, 'dataset' | 'getAttribute' | 'setAttribute'>;

const FAVICON_DIRS: Readonly<Record<AppIcon, string>> = {
    ghost: '',
    pumpkin: 'app-icons/pumpkin',
    santa: 'app-icons/santa',
};

const FAVICON_LINKS = 'link[rel="icon"], link[rel="apple-touch-icon"]';
