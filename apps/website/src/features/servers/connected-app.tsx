import * as React from 'react';
import { HausServerProvider } from '../../lib/haus-server.tsx';
import { UpdateRequiredGate } from './update-required-gate.tsx';

const DevPerfTools = import.meta.env.DEV
    ? React.lazy(() => import('../dev-tools/dev-perf-tools.tsx'))
    : null;

export function ConnectedApp({ children }: React.PropsWithChildren) {
    return (
        <HausServerProvider>
            <UpdateRequiredGate>{children}</UpdateRequiredGate>
            {DevPerfTools ? (
                <React.Suspense fallback={null}>
                    <DevPerfTools />
                </React.Suspense>
            ) : null}
        </HausServerProvider>
    );
}
