import { hausTrpc } from '../../lib/haus-server.tsx';

export function useLiveSetup() {
    return hausTrpc.computer.liveSetup.useMutation();
}
