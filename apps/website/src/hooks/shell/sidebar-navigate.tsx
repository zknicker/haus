import * as React from 'react';
import { useStableNavigate } from './use-stable-navigate.ts';

export type SidebarNavigate = ReturnType<typeof useStableNavigate>;

const SidebarNavigateContext = React.createContext<SidebarNavigate | null>(null);

export function SidebarNavigateProvider({ children }: { children: React.ReactNode }) {
    const navigate = useStableNavigate();
    return <SidebarNavigateContext value={navigate}>{children}</SidebarNavigateContext>;
}

export function useSidebarNavigate() {
    const navigate = React.use(SidebarNavigateContext);
    if (!navigate) {
        throw new Error('Sidebar rows render inside SidebarNavigateProvider.');
    }
    return navigate;
}
