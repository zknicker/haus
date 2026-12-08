import { Toast } from '@heroui/react';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './app.tsx';
import { DevModeProvider } from './components/dev-mode-provider.tsx';
import { stampStoredAppearance, ThemeProvider } from './components/theme-provider.tsx';
import { installStrayFileDropGuard } from './features/servers/chat/composer-file-drop.ts';
import { DesktopEditContextMenuProvider } from './features/shell/desktop-edit-context-menu.tsx';
import { AppAuthProvider, seedDesktopAppSession } from './lib/app-auth.tsx';
import { getDesktopBridge, isElectronDesktopApp } from './lib/desktop-bridge.ts';
import './styles/global.css';

const rootElement = document.getElementById('root');

if (!rootElement) {
    throw new Error('Root element not found.');
}

stampStoredAppearance();
installStrayFileDropGuard(window);
if (isElectronDesktopApp()) {
    seedDesktopAppSession();
}

if (isElectronDesktopApp() && navigator.userAgent.includes('Mac')) {
    document.documentElement.classList.add('macos-electron');

    // WARNING: Renderer blur also fires when focus moves into an iframe, so window dimming must follow the main process focus signal.
    getDesktopBridge()?.onWindowFocusChanged?.((focused) => {
        document.documentElement.classList.toggle('window-blurred', !focused);
    });
}

createRoot(rootElement).render(
    <StrictMode>
        <AppAuthProvider>
            <ThemeProvider>
                <DevModeProvider>
                    <DesktopEditContextMenuProvider>
                        <App />
                    </DesktopEditContextMenuProvider>
                    <Toast.Provider placement="top end" width={360} />
                </DevModeProvider>
            </ThemeProvider>
        </AppAuthProvider>
    </StrictMode>
);
