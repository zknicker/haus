import { useEffect, useState } from 'react';
import type { ComputerUsePermission } from '../../features/computers/computer-use-model.ts';

export function usePermissionGuide(
    permission: ComputerUsePermission | undefined,
    appPath: string,
    onClose: (id: null) => void
) {
    const [failed, setFailed] = useState(false);
    const guide = typeof window === 'undefined' ? undefined : window.hausDesktop?.permissionGuide;
    const id = permission?.id;
    const steps = permission?.steps;
    const pane = permission?.pane;
    useEffect(() => {
        if (!guide || !id || !pane || !steps) {
            setFailed(false);
            return;
        }
        let active = true;
        guide({ id, pane, steps, appPath })
            .then((result) => {
                if (!active) {
                    return;
                }
                if (result === 'closed') {
                    onClose(null);
                } else {
                    setFailed(true);
                }
            })
            .catch((error) => {
                console.error('Could not open the Haus Computer guide', error);
                if (active) {
                    setFailed(true);
                }
            });
        return () => {
            active = false;
            void guide(null).catch((error) => console.error('Could not close the guide', error));
        };
    }, [guide, id, pane, steps, appPath, onClose]);
    return Boolean(guide && id && !failed);
}
