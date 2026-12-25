import { useNavigate } from 'react-router-dom';
import { useServerContext } from '../servers/server-context.ts';
import { openPullRequestInBrowser } from './open-pull-request-in-browser.ts';
import { pullRequestDestination } from './pull-request-destination.ts';
import { usePullRequestPanel } from './pull-request-panel.ts';

export function useOpenPullRequest() {
    const { server } = useServerContext();
    const navigate = useNavigate();
    const showInPanel = usePullRequestPanel();
    return (url: string) => {
        if (showInPanel(url)) {
            return;
        }
        const route = pullRequestDestination(url, server.slug);
        if (route) {
            navigate(route);
            return;
        }
        openPullRequestInBrowser(url);
    };
}
