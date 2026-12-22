import type { PullRequestPage } from '@haus/api';
import { Alert, Button, toast } from '@heroui/react';
import * as React from 'react';
import { openExternalLink } from '../../lib/open-external-link.ts';
import { MergePullRequestButton } from './merge-pull-request-button.tsx';
import { conflictsMessage, pullRequestStrip } from './pull-request-model.ts';
import { type OwningTask, SendToTaskButton } from './send-to-task-button.tsx';

export function PullRequestStatus({
    onCheckAgain,
    page,
    task,
}: {
    onCheckAgain: () => Promise<unknown>;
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
            {mergeability.state === 'checking' ? (
                <CheckAgainButton onCheckAgain={onCheckAgain} />
            ) : null}
            {mergeability.state === 'conflicts' && task ? (
                <SendToTaskButton
                    key={reading.headSha}
                    message={conflictsMessage(reading.url, page.baseRef)}
                    task={task}
                />
            ) : null}
            {previewUrl ? <OpenPreviewButton url={previewUrl} /> : null}
            <MergePullRequestButton page={page} />
        </Alert>
    );
}

function CheckAgainButton({ onCheckAgain }: { onCheckAgain: () => Promise<unknown> }) {
    const [isPending, setIsPending] = React.useState(false);
    const checkAgain = () => {
        setIsPending(true);
        void onCheckAgain().finally(() => setIsPending(false));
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
