import { Button, Modal } from '@heroui/react';
import { FolderSearchIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useId, useState } from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import {
    type RepoFolderTarget,
    useLinkRepoFolders,
    useScanRepoFolders,
} from '../../hooks/servers/use-computer-repo-folders.ts';
import { LinkCheckoutsBody } from './link-checkouts-body.tsx';
import { type LinkCheckoutsEvent, linkCheckouts, startLinkCheckouts } from './link-checkouts.ts';

interface LinkCheckoutsProps {
    canAddToServer: boolean;
    deviceName: string;
    picks: boolean;
    target: RepoFolderTarget;
}

export function LinkCheckoutsDialog({
    onClose,
    open,
    ...props
}: LinkCheckoutsProps & { onClose: () => void; open: boolean }) {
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
                            <Icon className="size-5" icon={FolderSearchIcon} />
                        </Modal.Icon>
                        <Modal.Heading>Link checkouts</Modal.Heading>
                        <p>Find git checkouts you already have on {props.deviceName}.</p>
                    </Modal.Header>
                    {open ? <LinkCheckoutsFlow {...props} onClose={onClose} /> : null}
                </Modal.Dialog>
            </Modal.Container>
        </Modal.Backdrop>
    );
}

function LinkCheckoutsFlow({
    canAddToServer,
    onClose,
    picks,
    target,
}: LinkCheckoutsProps & { onClose: () => void }) {
    const formId = useId();
    const [state, setState] = useState(startLinkCheckouts);
    const scan = useScanRepoFolders();
    const link = useLinkRepoFolders(target);
    const step = (event: LinkCheckoutsEvent) =>
        setState((current) => linkCheckouts(current, event));
    const failed = (error: unknown) =>
        step({ message: error instanceof Error ? error.message : 'Try again.', type: 'failed' });

    const advance = () => {
        const next = linkCheckouts(state, { type: state.kind === 'choose' ? 'scan' : 'link' });
        setState(next);
        if (next.kind === 'scanning') {
            scan.mutateAsync({ ...target, path: next.path }).then(
                (result) => step({ canAddToServer, scan: result, type: 'scanned' }),
                failed
            );
        }
        if (next.kind === 'linking') {
            link.mutateAsync({ ...target, paths: [...next.selected] }).then(
                (result) => step({ outcomes: result.outcomes, type: 'linked' }),
                failed
            );
        }
    };

    return (
        <>
            <Modal.Body>
                <LinkCheckoutsBody
                    canAddToServer={canAddToServer}
                    formId={formId}
                    onStep={step}
                    onSubmit={advance}
                    picks={picks}
                    state={state}
                />
            </Modal.Body>
            <Modal.Footer>
                {state.kind === 'linked' ? (
                    <Button onPress={onClose}>Done</Button>
                ) : (
                    <>
                        {state.kind === 'results' || state.kind === 'failed' ? (
                            <Button onPress={() => step({ type: 'back' })} variant="secondary">
                                Back
                            </Button>
                        ) : (
                            <Button onPress={onClose} variant="secondary">
                                Cancel
                            </Button>
                        )}
                        {state.kind === 'failed' ? null : (
                            <Button
                                form={formId}
                                isDisabled={submitDisabled(state)}
                                isPending={state.kind === 'scanning' || state.kind === 'linking'}
                                type="submit"
                            >
                                {state.kind === 'choose' || state.kind === 'scanning'
                                    ? 'Scan'
                                    : `Link ${state.selected.length || ''}`.trim()}
                            </Button>
                        )}
                    </>
                )}
            </Modal.Footer>
        </>
    );
}

function submitDisabled(state: ReturnType<typeof linkCheckouts>) {
    if (state.kind === 'choose') {
        return state.path.trim().length === 0;
    }
    return state.kind === 'results' && state.selected.length === 0;
}
