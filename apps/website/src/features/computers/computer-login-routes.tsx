import { Outlet } from 'react-router-dom';
import { useAppAuth } from '../../lib/app-auth.tsx';
import { HausServerProvider } from '../../lib/haus-server.tsx';

export function ComputerLoginRoutes() {
    const { session } = useAppAuth();
    return (
        <HausServerProvider key={session?.user.id ?? 'signed-out'}>
            <Outlet />
        </HausServerProvider>
    );
}
