import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { serverRoute } from '../servers/server-routes.ts';
import { requestHomePromptFocus } from './home-prompt-focus.ts';

export function useStartTask(slug: string) {
    const navigate = useSidebarNavigate();
    return () => {
        navigate(serverRoute(slug));
        requestHomePromptFocus();
    };
}
