import * as React from 'react';
import { UNSAFE_PortalProvider } from 'react-aria/PortalProvider';

export function TabOverlays({
    children,
    visible,
}: {
    children: React.ReactNode;
    visible: boolean;
}) {
    const [host] = React.useState(() => document.createElement('div'));
    const getContainer = React.useCallback(() => host, [host]);
    React.useLayoutEffect(() => {
        document.body.append(host);
        return () => host.remove();
    }, [host]);
    React.useLayoutEffect(() => {
        host.hidden = !visible;
    }, [host, visible]);
    return <UNSAFE_PortalProvider getContainer={getContainer}>{children}</UNSAFE_PortalProvider>;
}
