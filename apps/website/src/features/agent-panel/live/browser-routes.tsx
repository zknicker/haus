import { Button, Input, Label, Modal, TextField, toast } from '@heroui/react';
import { BrowserIcon, Settings02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { hausTrpc, type ServerDetail } from '../../../lib/haus-server.tsx';
import { queryPolicy } from '../../../lib/query-policy.ts';
import { computerLabel } from '../../computers/presentation.ts';
import { BrowserChoice } from '../../settings/browser/browser-choice.tsx';

interface Subject {
    agentId: string;
    serverId: string;
}
interface Rule {
    computerId: string;
    domains: string[];
}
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
                        <Modal.Header>
                            <Modal.Heading>Browser settings</Modal.Heading>
                        </Modal.Header>
                        <Modal.Body>
                            <BrowserPreferences {...props} close={() => setOpen(false)} />
                        </Modal.Body>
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
    close,
}: SettingsProps & { close: () => void }) {
    const subject = { agentId, serverId: server.id };
    const current = hausTrpc.browser.readRoute.useQuery(subject, {
        ...queryPolicy.syncedSnapshot,
        refetchOnMount: 'always',
    });
    const [editing, setEditing] = React.useState(false);
    function finishEditing() {
        setEditing(false);
        close();
    }
    const rule = current.data;
    const canEdit = server.role === 'admin' || server.role === 'owner';
    return (
        <div className="flex flex-col gap-4 pb-2">
            <section className="flex flex-col gap-1">
                <h3 className="text-sm font-medium">Browsing together</h3>
                <p className="text-muted text-sm">
                    When you ask to see a page, it opens beside chat. Your Agent uses Chrome for
                    independent research.
                </p>
            </section>
            <section className="flex flex-col gap-2">
                <h3 className="text-sm font-medium">Site restrictions</h3>
                {current.isError ? (
                    <p role="alert">Couldn’t load site restrictions.</p>
                ) : rule === undefined ? (
                    <p role="status">Loading…</p>
                ) : editing ? (
                    <RouteForm subject={subject} initial={rule} close={finishEditing} />
                ) : (
                    <>
                        {rule ? (
                            <SavedRule rule={rule} serverId={server.id} />
                        ) : (
                            <p className="text-muted text-sm">
                                No sites require a specific device for this Agent.
                            </p>
                        )}
                        {canEdit ? (
                            <Button
                                size="sm"
                                variant="secondary"
                                className="self-start"
                                onPress={() => setEditing(true)}
                            >
                                {rule ? 'Edit restriction' : 'Add restriction'}
                            </Button>
                        ) : null}
                    </>
                )}
            </section>
            {!editing ? (
                <section className="flex flex-col gap-2">
                    <h3 className="text-sm font-medium">Saved sign-ins</h3>
                    <p className="text-muted text-sm">
                        Haus keeps your sign-ins for this Agent on this device, separate from your
                        other tabs.
                    </p>
                    {clear ? (
                        <ClearSignIns clear={clear} close={close} />
                    ) : (
                        <p className="text-muted text-sm">
                            Clear them from the settings in the Haus browser tab.
                        </p>
                    )}
                </section>
            ) : null}
        </div>
    );
}

function SavedRule({ rule, serverId }: { rule: Rule; serverId: string }) {
    const devices = useComputers(serverId);
    const assigned = devices.data?.find((device) => device.id === rule.computerId);
    return (
        <p className="text-muted text-sm wrap-anywhere">
            {assigned ? computerLabel(assigned) : 'Assigned device'} only ·{' '}
            {rule.domains.join(', ')}
        </p>
    );
}

function ClearSignIns({ clear, close }: { clear: () => Promise<void>; close: () => void }) {
    const [confirm, setConfirm] = React.useState(false);
    const [pending, setPending] = React.useState(false);
    async function remove() {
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
    return confirm ? (
        <div className="flex flex-col gap-2">
            <p className="text-sm">Close this tab and delete its cookies and site data?</p>
            <div className="flex gap-2">
                <Button
                    variant="danger"
                    isPending={pending}
                    size="sm"
                    onPress={() => void remove()}
                >
                    Clear browser data
                </Button>
                <Button
                    variant="ghost"
                    size="sm"
                    isDisabled={pending}
                    onPress={() => setConfirm(false)}
                >
                    Cancel
                </Button>
            </div>
        </div>
    ) : (
        <Button
            variant="secondary"
            className="self-start"
            size="sm"
            onPress={() => setConfirm(true)}
        >
            Clear sign-ins
        </Button>
    );
}

function RouteForm({
    subject,
    initial,
    close,
}: {
    subject: Subject;
    initial: Rule | null;
    close: () => void;
}) {
    const devices = useComputers(subject.serverId);
    const [computerId, setDevice] = React.useState(initial?.computerId ?? null);
    const [sites, setSites] = React.useState(initial?.domains.join(', ') ?? '');
    const utils = hausTrpc.useUtils();
    const save = hausTrpc.browser.saveRoute.useMutation({
        onSuccess: (rule) => {
            utils.browser.readRoute.setData(subject, rule);
            close();
        },
        onError: () => toast.danger('Check the domain names and this Agent’s device access.'),
    });
    const domains = sites.split(/[\s,]+/u).filter(Boolean);
    return (
        <div className="flex w-full flex-col gap-3">
            <TextField value={sites} onChange={setSites}>
                <Label>Sites that require this device</Label>
                <Input placeholder="etsy.com, example.com" />
            </TextField>
            <BrowserChoice
                label="Device"
                value={computerId}
                onChange={setDevice}
                isDisabled={save.isPending}
                options={(devices.data ?? []).map((device) => ({
                    id: device.id,
                    label: computerLabel(device),
                }))}
            />
            <p className="text-muted text-sm">
                These sites and their subdomains open only on this device. All Chrome work for this
                Agent also stays here. If the device is offline, Chrome is unavailable.
            </p>
            <div className="flex items-center gap-2">
                {initial ? (
                    <Button
                        variant="ghost"
                        size="sm"
                        isDisabled={save.isPending}
                        onPress={() => save.mutate({ ...subject, rule: null })}
                    >
                        Remove
                    </Button>
                ) : null}
                <Button variant="ghost" size="sm" className="ms-auto" onPress={close}>
                    Cancel
                </Button>
                <Button
                    size="sm"
                    isDisabled={!computerId || !domains.length || save.isPending}
                    onPress={() => {
                        if (computerId) {
                            save.mutate({ ...subject, rule: { computerId, domains } });
                        }
                    }}
                >
                    Save
                </Button>
            </div>
        </div>
    );
}
