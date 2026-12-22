import { hausTrpc } from '../../lib/haus-server.tsx';
import { savedOrThrow, useInstantWrite } from '../../lib/instant-write.ts';
import { queryPolicy } from '../../lib/query-policy.ts';
import { publicLinkRemovedShown } from './artifact-shown.ts';

export function useArtifactPublicLink(serverId: string, artifactId: string) {
    const query = hausTrpc.artifact.publicLink.useQuery(
        { artifact_id: artifactId, serverId },
        { ...queryPolicy.syncedSnapshot, enabled: serverId !== '' }
    );
    return query.data?.link ?? null;
}

export function useArtifactPublicLinkMutations(serverId: string) {
    const utils = hausTrpc.useUtils();
    const { write } = useInstantWrite('inline');
    const share = hausTrpc.artifact.share.useMutation({
        onSuccess: (result) =>
            utils.artifact.publicLink.setData(
                { artifact_id: result.artifact_id, serverId },
                result
            ),
    });
    return {
        enable: async (artifactId: string) => {
            const { link } = await share.mutateAsync({ artifact_id: artifactId, serverId });
            if (!link) {
                throw new Error('The Server returned no public link.');
            }
            return link.url;
        },
        disable: (artifactId: string) =>
            savedOrThrow(
                write({
                    field: 'publicLink',
                    record: `artifact:${artifactId}`,
                    send: () =>
                        utils.client.artifact.unshare.mutate({ artifact_id: artifactId, serverId }),
                    shows: publicLinkRemovedShown(serverId, artifactId),
                })
            ),
    };
}
