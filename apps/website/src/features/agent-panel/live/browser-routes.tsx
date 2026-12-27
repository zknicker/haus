import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Modal, Separator, toast } from '@heroui/react';
import {
    BrowserIcon,
    CookieIcon,
    Globe02Icon,
    Settings02Icon,
} from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { AddButton } from '../../../components/ui/add-button.tsx';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import { LoadingMark } from '../../../components/ui/loading-mark.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { hausTrpc, type ServerDetail } from '../../../lib/haus-server.tsx';
import { queryPolicy } from '../../../lib/query-policy.ts';
import { computerLabel } from '../../computers/presentation.ts';
import { type Rule, SiteRestrictions } from './site-restrictions.tsx';

interface SettingsProps {
    agentId: string;
    server: ServerDetail;
    toolbar?: boolean;
    clear?: () => Promise<void>;
}

export function BrowserRoutes(props: SettingsProps) {
    const [open, setOpen] = React.useState(false);
    return (
        <>
            <Button
                aria-label="Browser settings"
                isIconOnly={props.toolbar}
                size="sm"
                variant="ghost"
                className={props.toolbar ? undefined : 'self-start'}
                onPress={() => setOpen(true)}
            >
                <Icon icon={props.toolbar ? Settings02Icon : BrowserIcon} size={16} />
                {props.toolbar ? null : 'Browser settings'}
            </Button>
            <Modal.Backdrop isOpen={open} onOpenChange={setOpen}>
                <Modal.Container size="md" scroll="inside">
                    <Modal.Dialog>
                        <Modal.CloseTrigger />
                        <BrowserPreferences {...props} close={() => setOpen(false)} />
                    </Modal.Dialog>
                </Modal.Container>
            </Modal.Backdrop>
        </>
    );
}

function BrowserPreferences({
    agentId,
    server,
    clear,
    toolbar,
    close,
}: SettingsProps & { close: () => void }) {
    const subject = { agentId, serverId: server.id };
    const current = hausTrpc.browser.readRoute.useQuery(subject, {
        ...queryPolicy.syncedSnapshot,
        refetchOnMount: 'always',
    });
    const [editing, setEditing] = React.useState<Rule | null | undefined>(undefined);
    const rule = current.data;
    const canEdit = server.role === 'admin' || server.role === 'owner';
    if (editing !== undefined) {
        return (
            <SiteRestrictions
                subject={subject}
                initial={editing}
                close={() => setEditing(undefined)}
            />
        );
    }
    return (
        <>
            <Modal.Header>
                <Modal.Heading>Browser settings</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
                <ItemCardGroup variant="transparent">
                    <ItemCard>
                        <Icon icon={Globe02Icon} size={18} />
                        <ItemCard.Content>
                            <ItemCard.Title>Site restrictions</ItemCard.Title>
                            {rule ? (
                                <SavedRule compact={canEdit} rule={rule} serverId={server.id} />
                            ) : current.isError ? (
                                <span role="alert">Couldn’t load site restrictions.</span>
                            ) : rule === undefined ? (
                                <LoadingMark aria-label="Loading site restrictions" />
                            ) : (
                                <ItemCard.Description>None</ItemCard.Description>
                            )}
                        </ItemCard.Content>
                        {canEdit && rule !== undefined ? (
                            <ItemCard.Action>
                                {rule ? (
                                    <Button
                                        size="sm"
                                        variant="secondary"
                                        onPress={() => setEditing(rule)}
                                    >
                                        Edit
                                    </Button>
                                ) : (
                                    <AddButton
                                        label="Add site restriction"
                                        onPress={() => setEditing(null)}
                                    />
                                )}
                            </ItemCard.Action>
                        ) : null}
                    </ItemCard>
                    {toolbar ? (
                        <>
                            <Separator orientation="horizontal" />
                            <ItemCard>
                                <Icon icon={CookieIcon} size={18} />
                                <ItemCard.Content>
                                    <ItemCard.Title>Browser data</ItemCard.Title>
                                    <ItemCard.Description>
                                        Cookies and site data
                                    </ItemCard.Description>
                                </ItemCard.Content>
                                <ItemCard.Action>
                                    <ClearBrowserData clear={clear} close={close} />
                                </ItemCard.Action>
                            </ItemCard>
                        </>
                    ) : null}
                </ItemCardGroup>
            </Modal.Body>
        </>
    );
}

function SavedRule({
    rule,
    serverId,
    compact,
}: {
    rule: Rule;
    serverId: string;
    compact: boolean;
}) {
    const devices = useComputers(serverId);
    const assigned = devices.data?.find((device) => device.id === rule.computerId);
    const sites =
        compact && rule.domains.length > 1
            ? `${rule.domains.length} domains`
            : rule.domains.join(', ');
    return (
        <ItemCard.Description className="wrap-anywhere whitespace-normal">
            {sites}
            {assigned ? ` · ${computerLabel(assigned)} only` : null}
        </ItemCard.Description>
    );
}

function ClearBrowserData({ clear, close }: { clear: SettingsProps['clear']; close: () => void }) {
    const [confirm, setConfirm] = React.useState(false);
    const [pending, setPending] = React.useState(false);
    async function remove() {
        if (!clear) {
            return;
        }
        setPending(true);
        try {
            await clear();
            toast.success('Browser data cleared');
            close();
        } catch {
            toast.danger('Couldn’t clear browser data');
        } finally {
            setPending(false);
        }
    }
    return (
        <>
            <Button
                isDisabled={!clear}
                variant="danger-soft"
                size="sm"
                onPress={() => setConfirm(true)}
            >
                Clear
            </Button>
            <ConfirmDialog
                heading="Clear browser data?"
                body="This closes the tab and clears local sign-ins."
                confirmLabel="Clear data"
                status="danger"
                isOpen={confirm}
                isPending={pending}
                onOpenChange={setConfirm}
                onConfirm={() => void remove()}
            />
        </>
    );
}
