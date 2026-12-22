import { hausTrpc } from '../../lib/haus-server.tsx';

export function useMergePullRequest() {
    const utils = hausTrpc.useUtils();
    return hausTrpc.pullRequest.merge.useMutation({
        onSettled: (_result, _error, { number, repository, serverId }) =>
            utils.pullRequest.get.invalidate({ number, repository, serverId }),
    });
}
