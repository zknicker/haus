import { Sidebar } from '@heroui-pro/react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { DesktopPanesContext } from '../../hooks/desktop-panes/desktop-panes-context.ts';
import { app, paneWindow } from '../../test-support/desktop-panes.ts';
import { ShellSidebar, ShellSidebarPage } from './shell-sidebar.tsx';

document.documentElement.classList.add('macos-electron');
Object.assign(window, { hausDesktop: { loadsApp: true } });
const { panes } = paneWindow();
panes.goTo(app('tasks'));
const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(
        <MemoryRouter>
            <DesktopPanesContext value={panes}>
                <Sidebar.Provider>
                    <ShellSidebar activePage="tasks" slug="dev">
                        <ShellSidebarPage ariaLabel="Tasks" value="tasks">
                            Tasks
                        </ShellSidebarPage>
                    </ShellSidebar>
                </Sidebar.Provider>
            </DesktopPanesContext>
        </MemoryRouter>
    );
}
