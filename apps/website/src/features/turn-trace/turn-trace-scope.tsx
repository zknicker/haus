import * as React from 'react';

export interface TurnTraceWorkspace {
    readonly agentId: string;
    readonly serverId: string;
}

export interface TurnTraceScope {
    readonly axisMs: number;
    readonly gridTicks?: readonly number[];
    readonly workspace: TurnTraceWorkspace | null;
}

const TurnTraceScopeContext = React.createContext<TurnTraceScope>({
    axisMs: 0,
    workspace: null,
});

export function TurnTraceScopeProvider({
    children,
    scope,
}: {
    children: React.ReactNode;
    scope: TurnTraceScope;
}) {
    return <TurnTraceScopeContext value={scope}>{children}</TurnTraceScopeContext>;
}

export function useTurnTraceScope(): TurnTraceScope {
    return React.use(TurnTraceScopeContext);
}
