import type { PullRequestMergeMethod, PullRequestPage } from '@haus/api';
import { Alert, AlertDialog, Button, Radio, RadioGroup } from '@heroui/react';
import { useServerContext } from '../servers/server-context.ts';
import { mergeMethodLabels } from './pull-request-model.ts';
import { useMergeDialog } from './use-merge-dialog.ts';

export function MergePullRequestButton({ page }: { page: PullRequestPage }) {
    const { server } = useServerContext();
    const dialog = useMergeDialog(page, server.id);
    const { failure, isPending, method, methods } = dialog;
    return (
        <>
            {dialog.canMerge ? (
                <Button onPress={() => dialog.setIsOpen(true)} size="sm">
                    Merge
                </Button>
            ) : null}
            <AlertDialog isOpen={dialog.isOpen} onOpenChange={dialog.setIsOpen}>
                <AlertDialog.Backdrop isDismissable={!isPending}>
                    <AlertDialog.Container size="sm">
                        <AlertDialog.Dialog>
                            <AlertDialog.Header>
                                <AlertDialog.Heading>
                                    Merge #{page.reading.number} into {page.baseRef}?
                                </AlertDialog.Heading>
                            </AlertDialog.Header>
                            <AlertDialog.Body className="flex flex-col gap-4">
                                {method && methods.length > 1 ? (
                                    <MergeMethods
                                        method={method}
                                        methods={methods}
                                        onChange={dialog.choose}
                                    />
                                ) : null}
                                {method && methods.length === 1 ? mergeMethodLabels[method] : null}
                                {failure ? <MergeFailure reason={failure} /> : null}
                            </AlertDialog.Body>
                            <AlertDialog.Footer>
                                <Button isDisabled={isPending} slot="close" variant="secondary">
                                    Cancel
                                </Button>
                                <Button isPending={isPending} onPress={dialog.confirm}>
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
