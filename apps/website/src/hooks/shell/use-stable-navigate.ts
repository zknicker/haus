import { useCallback, useLayoutEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useRouteHistoryMode } from './same-route-push.ts';

export function useStableNavigate(): (href: string) => void {
    const navigate = useNavigate();
    const historyMode = useRouteHistoryMode();
    const latest = useRef({ historyMode, navigate });
    useLayoutEffect(() => {
        latest.current = { historyMode, navigate };
    });
    return useCallback((href: string) => {
        const mode = latest.current.historyMode(href);
        if (mode !== 'skip') {
            latest.current.navigate(href, { replace: mode === 'replace' });
        }
    }, []);
}
