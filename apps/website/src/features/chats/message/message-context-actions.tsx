import * as React from 'react';
import type { SessionNoticeRow } from '../chat-transcript-row-model.ts';
import { SessionNoticeDrawer } from '../chat-transcript-system-step.tsx';

interface MessageContextActionsValue {
    onViewSessionDetails?: () => void;
    onViewTurnDetails: () => void;
}

const MessageContextActions = React.createContext<null | MessageContextActionsValue>(null);

export function MessageContextActionsProvider({
    children,
    onViewTurnDetails,
    sessionNotice = null,
}: {
    children: React.ReactNode;
    onViewTurnDetails: () => void;
    sessionNotice?: SessionNoticeRow | null;
}) {
    const [sessionOpen, setSessionOpen] = React.useState(false);
    const [sessionMounted, setSessionMounted] = React.useState(false);
    const openSession = React.useCallback(() => {
        setSessionMounted(true);
        setSessionOpen(true);
    }, []);
    const value = React.useMemo(
        () => ({
            onViewSessionDetails: sessionNotice ? openSession : undefined,
            onViewTurnDetails,
        }),
        [onViewTurnDetails, openSession, sessionNotice]
    );

    return (
        <MessageContextActions value={value}>
            {children}
            {sessionNotice && sessionMounted ? (
                <SessionNoticeDrawer
                    isOpen={sessionOpen}
                    onOpenChange={setSessionOpen}
                    row={sessionNotice}
                />
            ) : null}
        </MessageContextActions>
    );
}

export function useMessageContextActions() {
    return React.use(MessageContextActions);
}
