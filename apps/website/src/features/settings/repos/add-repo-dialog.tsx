import { Button, Modal, SearchField } from '@heroui/react';
import { RepositoryIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useDeferredValue, useMemo, useRef, useState } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useRepoAdd } from '../../../hooks/repos/use-repo-add.ts';
import { useRepoReachable } from '../../../hooks/repos/use-repo-reachable.ts';
import { useRepos } from '../../../hooks/repos/use-repos.ts';
import { addRepoPicker } from './add-repo-picker.ts';
import { AddRepoResults } from './add-repo-results.tsx';

export function AddRepoDialog({
    isLinked,
    onClose,
    owner,
    serverId,
}: {
    isLinked: boolean;
    onClose: () => void;
    owner: string | null;
    serverId: string;
}) {
    const { add } = useRepoAdd(serverId);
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
                        <AddRepoPicker
                            key={shown}
                            isLinked={isLinked}
                            onAdd={(repository) => void add(repository)}
                            owner={shown}
                            serverId={serverId}
                        />
                    </Modal.Body>
                    <Modal.Footer>
                        <Button onPress={onClose}>Done</Button>
                    </Modal.Footer>
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function AddRepoPicker({
    isLinked,
    onAdd,
    owner,
    serverId,
}: {
    isLinked: boolean;
    onAdd: (repository: string) => void;
    owner: string;
    serverId: string;
}) {
    const [query, setQuery] = useState('');
    const deferredQuery = useDeferredValue(query);
    const reachable = useRepoReachable(serverId, owner, isLinked);
    const repos = useRepos(serverId).data?.repos;
    const added = useMemo(() => new Set(repos?.map((repo) => repo.repository)), [repos]);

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
            <AddRepoResults
                onAdd={onAdd}
                onRetry={() => void reachable.refetch()}
                picker={addRepoPicker({
                    added,
                    error: reachable.error,
                    query: deferredQuery,
                    reachable: reachable.data,
                })}
            />
        </div>
    );
}
