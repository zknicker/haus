import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { ServerErrorView } from '../../routes/app/server-error-page.tsx';
import { serverRoute } from '../servers/server-routes.ts';
import { useDesktopShell } from './use-pane-navigator.ts';

export class PaneErrorBoundary extends React.Component<
    { children: React.ReactNode; resetKey: string },
    { error: unknown; failedKey: string | null }
> {
    override state = { error: null as unknown, failedKey: null as string | null };

    static getDerivedStateFromError(error: unknown) {
        return { error };
    }

    static getDerivedStateFromProps(
        props: { resetKey: string },
        state: { error: unknown; failedKey: string | null }
    ) {
        if (state.failedKey === null && state.error !== null) {
            return { failedKey: props.resetKey };
        }
        return state.failedKey !== null && state.failedKey !== props.resetKey
            ? { error: null, failedKey: null }
            : null;
    }

    override render() {
        return this.state.error === null ? (
            this.props.children
        ) : (
            <PaneErrorPage error={this.state.error} />
        );
    }
}

function PaneErrorPage({ error }: { error: unknown }) {
    const navigate = useNavigate();
    const { slug } = useDesktopShell().server;
    return (
        <ServerErrorView
            error={error}
            onBack={() => navigate(serverRoute(slug), { replace: true })}
        />
    );
}
