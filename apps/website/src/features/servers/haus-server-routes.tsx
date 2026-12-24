import * as React from 'react';
import { Outlet } from 'react-router-dom';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { SignInGate } from '../auth/sign-in-gate.tsx';
import { ConnectedApp } from './connected-app.tsx';
import { ServerEventListeners } from './server-event-listeners.tsx';

export function HausServerRoutes() {
    return (
        <SignInGate>
            <ConnectedApp>
                <DevelopmentBootstrap />
                <ServerEventListeners />
                <Outlet />
            </ConnectedApp>
        </SignInGate>
    );
}

function DevelopmentBootstrap() {
    const utils = hausTrpc.useUtils();
    const started = React.useRef(false);
    const { mutate: bootstrap } = hausTrpc.server.developmentBootstrap.useMutation({
        onSuccess: () => {
            void utils.server.invalidate();
        },
    });

    React.useEffect(() => {
        if (import.meta.env.DEV && !started.current) {
            started.current = true;
            bootstrap();
        }
    }, [bootstrap]);

    return null;
}
