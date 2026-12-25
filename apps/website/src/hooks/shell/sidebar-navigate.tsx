import * as React from 'react';
import { useFocusedPathname } from '../desktop-panes/use-focused-pane.ts';
import { useLatestCallback } from '../use-latest-callback.ts';
import { useStableNavigate } from './use-stable-navigate.ts';

export type SidebarNavigate = ReturnType<typeof useStableNavigate>;

const SidebarNavigateContext = React.createContext<SidebarNavigate | null>(null);
const ReadSidebarPathnameContext = React.createContext<(() => string) | null>(null);

export function SidebarNavigateProvider({ children }: { children: React.ReactNode }) {
    const navigate = useStableNavigate();
    const pathname = useFocusedPathname();
    const readPathname = useLatestCallback(() => pathname);
    return (
        <SidebarNavigateContext value={navigate}>
            <ReadSidebarPathnameContext value={readPathname}>{children}</ReadSidebarPathnameContext>
        </SidebarNavigateContext>
    );
}

export function useSidebarNavigate() {
    return required(React.use(SidebarNavigateContext));
}

export function useReadSidebarPathname() {
    return required(React.use(ReadSidebarPathnameContext));
}

function required<Value>(value: Value | null) {
    if (value === null) {
        throw new Error('Sidebar rows render inside SidebarNavigateProvider.');
    }
    return value;
}
