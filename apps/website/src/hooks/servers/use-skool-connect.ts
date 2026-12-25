import { skoolSessionSchema } from '@haus/api';
import { toast } from '@heroui/react';
import { useRef, useState } from 'react';
import { getDesktopBridge } from '../../lib/desktop-bridge.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useOptionalDesktopPanes } from '../desktop-panes/desktop-panes-context.ts';

export function useSkoolConnect(serverId: string) {
    const panes = useOptionalDesktopPanes();
    const active = useRef<string | null>(null);
    const [connecting, setConnecting] = useState(false);
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.mcp.connectSkool.useMutation({
        onSuccess: async () => {
            await utils.mcp.list.invalidate({ serverId });
        },
    });
    const connect = async (connectionId?: string) => {
        const bridge = getDesktopBridge();
        if (!(panes && bridge?.skoolLogin)) {
            toast.danger('Connect Skool in the latest Haus desktop app.');
            return;
        }
        if (active.current) {
            return;
        }
        const viewId = crypto.randomUUID();
        active.current = viewId;
        setConnecting(true);
        try {
            const login = bridge.skoolLogin(viewId);
            panes.openOnRight({
                kind: 'browser',
                viewId,
                title: 'Sign in to Skool',
                url: 'https://www.skool.com/login',
            });
            const session = skoolSessionSchema.parse(await login);
            if (active.current !== viewId) {
                return;
            }
            const connection = await mutation.mutateAsync({ serverId, connectionId, session });
            toast.success('Skool connected. Choose which Captains can use it.');
            return connection;
        } catch (error) {
            const canceled =
                error instanceof Error && error.message.includes('sign-in was canceled');
            if (active.current === viewId && !canceled) {
                toast.danger(
                    'Skool could not connect. Sign in again, or close the sign-in page to cancel.'
                );
            }
        } finally {
            panes.dropWebPage(viewId);
            active.current = null;
            setConnecting(false);
        }
    };
    return { connect, connecting };
}
