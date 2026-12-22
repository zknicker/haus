import type { PullRequestMergeMethod, PullRequestPage } from '@haus/api';
import { Alert, AlertDialog, Button, Radio, RadioGroup } from '@heroui/react';
import * as React from 'react';
import { useMergePullRequest } from '../../hooks/pull-requests/use-merge-pull-request.ts';
import { useServerContext } from '../servers/server-context.ts';
import { mergeMethodLabels } from './pull-request-model.ts';

export function MergePullRequestButton({
    methods,
    page,
}: {
    methods: readonly PullRequestMergeMethod[];
    page: PullRequestPage;
}) {
    const { server } = useServerContext();
    const merge = useMergePullRequest();
    const [open, setOpen] = React.useState(false);
    const [chosen, setChosen] = React.useState<PullRequestMergeMethod | null>(null);
    const { headSha, number, repository } = page.reading;
    const method = methods.find((candidate) => candidate === chosen) ?? methods[0];
    const unanswered = merge.isError ? 'GitHub did not answer. Try again.' : null;
    const failure = merge.data?.kind === 'refused' ? merge.data.reason : unanswered;

    if (!(headSha && method)) {
        return null;
    }
    return (
        <>
            <Button
                onPress={() => {
                    merge.reset();
                    setOpen(true);
                }}
                size="sm"
            >
                Merge
            </Button>
            <AlertDialog isOpen={open} onOpenChange={setOpen}>
                <AlertDialog.Backdrop isDismissable={!merge.isPending}>
                    <AlertDialog.Container size="sm">
                        <AlertDialog.Dialog>
                            <AlertDialog.Header>
                                <AlertDialog.Heading>
                                    Merge #{number} into {page.baseRef}?
                                </AlertDialog.Heading>
                            </AlertDialog.Header>
                            <AlertDialog.Body className="flex flex-col gap-4">
                                {methods.length > 1 ? (
                                    <MergeMethods
                                        method={method}
                                        methods={methods}
                                        onChange={setChosen}
                                    />
                                ) : (
                                    mergeMethodLabels[method]
                                )}
                                {failure ? <MergeFailure reason={failure} /> : null}
                            </AlertDialog.Body>
                            <AlertDialog.Footer>
                                <Button
                                    isDisabled={merge.isPending}
                                    slot="close"
                                    variant="secondary"
                                >
                                    Cancel
                                </Button>
                                <Button
                                    isPending={merge.isPending}
                                    onPress={() =>
                                        merge.mutate(
                                            {
                                                headSha,
                                                method,
                                                number,
                                                repository,
                                                serverId: server.id,
                                            },
                                            {
                                                onSuccess: (result) => {
                                                    if (result.kind === 'merged') {
                                                        setOpen(false);
                                                    }
                                                },
                                            }
                                        )
                                    }
                                >
                                    Merge
                                </Button>
                            </AlertDialog.Footer>
                        </AlertDialog.Dialog>
                    </AlertDialog.Container>
                </AlertDialog.Backdrop>
            </AlertDialog>
        </>
    );
}

function MergeMethods({
    method,
    methods,
    onChange,
}: {
    method: PullRequestMergeMethod;
    methods: readonly PullRequestMergeMethod[];
    onChange: (method: PullRequestMergeMethod) => void;
}) {
    return (
        <RadioGroup
            aria-label="How to merge"
            onChange={(value) => {
                const next = methods.find((candidate) => candidate === value);
                if (next) {
                    onChange(next);
                }
            }}
            value={method}
        >
            {methods.map((candidate) => (
                <Radio key={candidate} value={candidate}>
                    <Radio.Content>
                        <Radio.Control>
                            <Radio.Indicator />
                        </Radio.Control>
                        {mergeMethodLabels[candidate]}
                    </Radio.Content>
                </Radio>
            ))}
        </RadioGroup>
    );
}

function MergeFailure({ reason }: { reason: string }) {
    return (
        <Alert status="danger">
            <Alert.Indicator />
            <Alert.Content>
                <Alert.Title>Could not merge</Alert.Title>
                <Alert.Description>{reason}</Alert.Description>
            </Alert.Content>
        </Alert>
    );
}
