import { useNavigate } from 'react-router-dom';
import { serverRoute } from '../../features/servers/server-routes.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function useInvitationPreview(token: string) {
    return hausTrpc.invitation.preview.useQuery({ token }, { enabled: token.length > 0 });
}

export function useAcceptInvitation() {
    const utils = hausTrpc.useUtils();
    const navigate = useNavigate();

    return hausTrpc.invitation.accept.useMutation({
        onSuccess: async (accepted) => {
            await utils.server.list.invalidate();
            navigate(serverRoute(accepted.serverSlug));
        },
    });
}
