import { useNavigate } from 'react-router-dom';
import { useLatestCallback } from '../use-latest-callback.ts';
import { useRouteHistoryMode } from './same-route-push.ts';

export function useStableNavigate() {
    const navigate = useNavigate();
    const historyMode = useRouteHistoryMode();
    return useLatestCallback(
        (href: string, options?: { flushSync?: boolean; replace?: boolean }) => {
            const mode = historyMode(href, options?.replace);
            if (mode !== 'skip') {
                navigate(href, { ...options, replace: mode === 'replace' });
            }
        }
    );
}
