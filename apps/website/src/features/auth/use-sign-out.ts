import { useCallback } from 'react';
import { useAppAuth } from '../../lib/app-auth.tsx';

export function useSignOut(): () => void {
    const { signOut } = useAppAuth();
    return useCallback(() => {
        void signOut();
    }, [signOut]);
}
