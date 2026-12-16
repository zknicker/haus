import type { Agent } from '@haus/api';
import { AlertDialog, Button } from '@heroui/react';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';

export function CaptainRenameDialog({
    agent,
    name,
    handle,
    open,
    onOpenChange,
    onConfirm,
}: {
    agent: Agent;
    name: string;
    handle: string;
    open: boolean;
    onOpenChange: (open: boolean) => void;
    onConfirm: () => void;
}) {
    const moving = handle !== agent.handle;
    return (
        <AlertDialog isOpen={open} onOpenChange={onOpenChange}>
            <AlertDialog.Backdrop isKeyboardDismissDisabled={false}>
                <AlertDialog.Container size="sm">
                    <AlertDialog.Dialog>
                        <AlertDialog.Header>
                            <AlertDialog.Heading>
                                <span className="flex items-center gap-3">
                                    <EntityAvatar name={name} src={agent.avatarUrl} size="md" />
                                    Rename Captain?
                                </span>
                            </AlertDialog.Heading>
                        </AlertDialog.Header>
                        <AlertDialog.Body>
                            <div className="flex flex-col gap-3 [overflow-wrap:anywhere]">
                                <div className="card-shell bg-surface-secondary text-foreground grid grid-cols-[1fr_auto_1fr] items-center gap-2 p-3 text-center">
                                    <div className="min-w-0">
                                        <div className="text-base font-medium">
                                            {name === agent.displayName ? (
                                                name
                                            ) : (
                                                <s className="decoration-muted">
                                                    {agent.displayName}
                                                </s>
                                            )}
                                        </div>
                                        <div>
                                            {moving ? (
                                                <s className="decoration-muted">@{agent.handle}</s>
                                            ) : (
                                                <>@{agent.handle}</>
                                            )}
                                        </div>
                                    </div>
                                    <span aria-hidden="true" className="text-muted text-xl">
                                        →
                                    </span>
                                    <div className="min-w-0">
                                        <div className="text-base font-semibold">{name}</div>
                                        <div>@{handle}</div>
                                    </div>
                                </div>
                                <p>
                                    {name} will announce the change in{' '}
                                    <strong className="text-foreground">#all</strong>.{' '}
                                    {moving ? (
                                        <>
                                            @{agent.handle} will stop working and may be claimed by
                                            someone else.
                                        </>
                                    ) : (
                                        'Changing back sends another announcement.'
                                    )}
                                </p>
                            </div>
                        </AlertDialog.Body>
                        <AlertDialog.Footer>
                            <Button slot="close" variant="tertiary">
                                Cancel
                            </Button>
                            <Button onPress={onConfirm}>Rename</Button>
                        </AlertDialog.Footer>
                    </AlertDialog.Dialog>
                </AlertDialog.Container>
            </AlertDialog.Backdrop>
        </AlertDialog>
    );
}
