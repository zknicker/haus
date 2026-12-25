import type { PullRequestMergeMethod, PullRequestPage } from '@haus/api';
import { toast } from '@heroui/react';
import * as React from 'react';
import { useMergePullRequest } from '../../hooks/pull-requests/use-merge-pull-request.ts';

interface MergeOffer {
    headSha: string;
    methods: readonly PullRequestMergeMethod[];
}

export function useMergeDialog({ mergeability, reading }: PullRequestPage, serverId: string) {
    const { headSha, number, repository } = reading;
    const merge = useMergePullRequest();
    const [isRequested, setIsRequested] = React.useState(false);
    const [pinned, setPinned] = React.useState<MergeOffer | null>(null);
    const [chosen, setChosen] = React.useState<PullRequestMergeMethod | null>(null);
    const offer: MergeOffer | null =
        mergeability.state === 'ready' && headSha
            ? { headSha, methods: mergeability.methods }
            : null;
    const headMoved = pinned?.headSha !== headSha;
    const isOpen = isRequested && !headMoved && (offer !== null || merge.isPending);
    const isStale = isRequested && !isOpen;

    React.useEffect(() => {
        if (!isStale || merge.isPending) {
            return;
        }
        // oxlint-disable-next-line react/set-state-in-effect -- closing marks the toast below as shown; state alone would repeat it.
        setIsRequested(false);
        if (headMoved) {
            announceHeadMoved();
        }
    }, [headMoved, isStale, merge.isPending]);

    const methods = pinned?.methods ?? [];
    const method = methods.find((candidate) => candidate === chosen) ?? methods[0] ?? null;
    const unanswered = merge.isError ? 'GitHub did not answer. Try again.' : null;
    return {
        canMerge: offer !== null,
        choose: setChosen,
        confirm: () => {
            if (!(isOpen && pinned && method)) {
                return;
            }
            merge.mutate(
                { headSha: pinned.headSha, method, number, repository, serverId },
                {
                    onSuccess: ({ kind }) => {
                        if (kind !== 'refused') {
                            setIsRequested(false);
                        }
                        if (kind === 'head-moved') {
                            announceHeadMoved();
                        }
                    },
                }
            );
        },
        failure: merge.data?.kind === 'refused' ? merge.data.reason : unanswered,
        isOpen,
        isPending: merge.isPending,
        method,
        methods,
        setIsOpen: (open: boolean) => {
            if (open) {
                merge.reset();
                setPinned(offer);
            }
            setIsRequested(open);
        },
    };
}

function announceHeadMoved() {
    toast.warning('The branch changed since you opened this page. Check it again, then merge.');
}
