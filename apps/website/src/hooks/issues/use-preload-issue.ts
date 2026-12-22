import * as React from 'react';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';

export function usePreloadIssue(serverId: string, code: string) {
    const utils = hausTrpc.useUtils();
    return React.useCallback(
        () => void utils.issue.get.prefetch({ code, serverId }, queryPolicy.syncedSnapshot),
        [code, serverId, utils]
    );
}
