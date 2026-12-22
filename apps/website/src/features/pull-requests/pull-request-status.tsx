import type { PullRequestPage } from '@haus/api';
import { Alert, Button, toast } from '@heroui/react';
import * as React from 'react';
import { usePullRequest } from '../../hooks/pull-requests/use-pull-request.ts';
import { openExternalLink } from '../../lib/open-external-link.ts';
import { useServerContext } from '../servers/server-context.ts';
import { MergePullRequestButton } from './merge-pull-request-button.tsx';
import { conflictsMessage, pullRequestStrip } from './pull-request-model.ts';
import { type OwningTask, SendToTaskButton } from './send-to-task-button.tsx';

export function PullRequestStatus({
    page,
    task,
}: {
    page: PullRequestPage;
    task: OwningTask | null;
}) {
    const { mergeability, previewUrl, reading } = page;
    const strip = pullRequestStrip(page);
    return (
        <Alert status={strip.status}>
            <Alert.Indicator />
            <Alert.Content>
                <Alert.Title>{strip.title}</Alert.Title>
                {strip.detail ? <Alert.Description>{strip.detail}</Alert.Description> : null}
            </Alert.Content>
            {mergeability.state === 'checking' ? <CheckAgainButton reading={reading} /> : null}
            {mergeability.state === 'conflicts' && task ? (
                <SendToTaskButton
                    key={reading.headSha}
                    message={conflictsMessage(reading.url, page.baseRef)}
                    task={task}
                />
            ) : null}
            {previewUrl ? <OpenPreviewButton url={previewUrl} /> : null}
            {mergeability.state === 'ready' ? (
                <MergePullRequestButton methods={mergeability.methods} page={page} />
            ) : null}
        </Alert>
    );
}

function CheckAgainButton({ reading }: Pick<PullRequestPage, 'reading'>) {
    const { server } = useServerContext();
    const [isPending, setIsPending] = React.useState(false);
    const { refetch } = usePullRequest({
        number: reading.number,
        repository: reading.repository,
        serverId: server.id,
    });
    const checkAgain = () => {
        setIsPending(true);
        void refetch().finally(() => setIsPending(false));
    };
    return (
        <Button isPending={isPending} onPress={checkAgain} size="sm" variant="ghost">
            Check again
        </Button>
    );
}

function OpenPreviewButton({ url }: { url: string }) {
    return (
        <Button
            onPress={() =>
                void openExternalLink(url).catch(() => toast.danger('Could not open the preview'))
            }
            size="sm"
            variant="ghost"
        >
            Open preview
        </Button>
    );
}
