import { useState } from 'react';
import { isElectronDesktopApp } from '../../lib/desktop-bridge.ts';

export function useIsDesktopApp() {
    const [isDesktopApp] = useState(isElectronDesktopApp);
    return isDesktopApp;
}
