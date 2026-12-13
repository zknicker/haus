import { Sidebar } from '@heroui-pro/react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import { ShellSidebar, ShellSidebarPage } from './shell-sidebar.tsx';

document.documentElement.classList.add('macos-electron');
const mount = document.querySelector('#root');
if (mount) {
    createRoot(mount).render(
        <MemoryRouter>
            <Sidebar.Provider>
                <ShellSidebar activePage="tasks" slug="dev">
                    <ShellSidebarPage ariaLabel="Tasks" value="tasks">
                        Tasks
                    </ShellSidebarPage>
                </ShellSidebar>
            </Sidebar.Provider>
        </MemoryRouter>
    );
}
