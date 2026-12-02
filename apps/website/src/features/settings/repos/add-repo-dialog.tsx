import { Button, Modal, SearchField } from '@heroui/react';
import { RepositoryIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useDeferredValue, useRef, useState } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useRepoAdd } from '../../../hooks/repos/use-repo-add.ts';
import { useRepoReachable } from '../../../hooks/repos/use-repo-reachable.ts';
import { type AddRepoStep, addRepoPicker, addRepoStep, reachableQuery } from './add-repo-picker.ts';
import { AddRepoResults } from './add-repo-results.tsx';

export function AddRepoDialog({
    onClose,
    owner,
    serverId,
}: {
    onClose: () => void;
    owner: string | null;
    serverId: string;
}) {
    const held = useRef(owner);
    if (owner) {
        held.current = owner;
    }
    const shown = owner ?? held.current ?? '';

    return (
        <Modal.Backdrop
            isDismissable
            isOpen={owner !== null}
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
                        <p>Repositories the Haus GitHub App reaches on {shown}.</p>
                    </Modal.Header>
                    <Modal.Body>
                        {owner ? <AddRepoPicker owner={owner} serverId={serverId} /> : null}
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onPress={onClose}>Done</Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function AddRepoPicker({ owner, serverId }: { owner: string; serverId: string }) {
    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(query);
    const [step, setStep] = useState<AddRepoStep>({ kind: 'picking' });
    const reachable = useRepoReachable(serverId, reachableQuery(owner, deferredQuery), true);
    const add = useRepoAdd(serverId);
    const picker = addRepoPicker({
        error: reachable.error,
        isPlaceholderData: reachable.isPlaceholderData,
        owner,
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
        <div className="flex flex-col gap-3">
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
                    <SearchField.Input placeholder="Search repositories" />
                    <SearchField.ClearButton />
                </SearchField.Group>
            </SearchField>
            <div className="h-80 overflow-y-auto">
                <AddRepoResults
                    onAdd={addRepository}
                    onRetry={() => void reachable.refetch()}
                    picker={picker}
                />
            </div>
        </div>
    );
}
