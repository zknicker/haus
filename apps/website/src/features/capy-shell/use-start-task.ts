import { useReadSidebarPathname, useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { captainIdOfRoute } from '../agent-panel/captain-chat-route.ts';
import { homeRoute } from '../servers/server-routes.ts';
import { requestHomePromptFocus } from './home-prompt-focus.ts';

export function useStartTask(slug: string) {
    const navigate = useSidebarNavigate();
    const readPathname = useReadSidebarPathname();
    return () => {
        navigate(homeRoute(slug, captainIdOfRoute(slug, readPathname())));
        requestHomePromptFocus();
    };
}
