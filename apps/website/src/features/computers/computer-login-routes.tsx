import { Outlet } from 'react-router-dom';
import { useAppAuth } from '../../lib/app-auth.tsx';
import { ConnectedApp } from '../servers/connected-app.tsx';

export function ComputerLoginRoutes() {
    const { session } = useAppAuth();
    return (
        <ConnectedApp key={session?.user.id ?? 'signed-out'}>
            <Outlet />
        </ConnectedApp>
    );
}
