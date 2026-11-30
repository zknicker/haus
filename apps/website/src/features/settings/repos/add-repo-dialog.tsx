import { Button, Modal, SearchField } from '@heroui/react';
import { RepositoryIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useDeferredValue, useState } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useRepoAdd } from '../../../hooks/repos/use-repo-add.ts';
import { useRepoReachable } from '../../../hooks/repos/use-repo-reachable.ts';
import { type AddRepoStep, addRepoPicker, addRepoStep } from './add-repo-picker.ts';
import { AddRepoResults } from './add-repo-results.tsx';

export function AddRepoDialog({
    onClose,
    open,
    serverId,
}: {
    onClose: () => void;
    open: boolean;
    serverId: string;
}) {
    return (
        <Modal.Backdrop
            isDismissable
            isOpen={open}
            onOpenChange={(next) => {
                if (!next) {
                    onClose();
                }
            }}
        >
            <Modal.Container size="md">
                <Modal.Dialog>
                    <Modal.CloseTrigger />
                    <Modal.Header>
                        <Modal.Icon className="modal__icon--neutral">
                            <Icon className="size-5" icon={RepositoryIcon} />
                        </Modal.Icon>
                        <Modal.Heading>Add repository</Modal.Heading>
                        <p>Repositories the Haus GitHub App reaches.</p>
                    </Modal.Header>
                    <Modal.Body>{open ? <AddRepoPicker serverId={serverId} /> : null}</Modal.Body>
                    <Modal.Footer>
                        <Button onPress={onClose} variant="secondary">
                            Done
                        </Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function AddRepoPicker({ serverId }: { serverId: string }) {
    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(query);
    const [step, setStep] = useState<AddRepoStep>({ kind: 'picking' });
    const reachable = useRepoReachable(serverId, deferredQuery, true);
    const add = useRepoAdd(serverId);
    const picker = addRepoPicker({
        error: reachable.error,
        isPlaceholderData: reachable.isPlaceholderData,
        query: deferredQuery,
        reachable: reachable.data,
        step,
    });

    const addRepository = (repository: string) => {
        const next = addRepoStep(step, { repository, type: 'add' });
        if (next === step) {
            return;
        }
        setStep(next);
        add.mutate(
            { repository, serverId },
            {
                onError: (error) =>
                    setStep((current) =>
                        addRepoStep(current, { message: error.message, type: 'failed' })
                    ),
                onSuccess: () => setStep((current) => addRepoStep(current, { type: 'succeeded' })),
            }
        );
    };

    return (
        <>
            <SearchField
                aria-label="Search repositories"
                autoFocus
                fullWidth
                name="repo-search"
                onChange={setQuery}
                value={query}
                variant="secondary"
            >
                <SearchField.Group>
                    <SearchField.SearchIcon />
                    <SearchField.Input placeholder="Search owner/name" />
                    <SearchField.ClearButton />
                </SearchField.Group>
            </SearchField>
            <AddRepoResults
                onAdd={addRepository}
                onRetry={() => void reachable.refetch()}
                picker={picker}
            />
        </>
    );
}
