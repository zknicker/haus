import {
    Button,
    Description,
    FieldError,
    Label,
    ListBox,
    Modal,
    Select,
    TextArea,
    TextField,
    toast,
} from '@heroui/react';
import * as React from 'react';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { hausTrpc } from '../../../lib/haus-server.tsx';
import { computerLabel } from '../../computers/presentation.ts';

export interface Rule {
    computerId: string;
    domains: string[];
}

export function SiteRestrictions({
    subject,
    initial,
    close,
}: {
    subject: { agentId: string; serverId: string };
    initial: Rule | null;
    close: () => void;
}) {
    const [computerId, setDevice] = React.useState(initial?.computerId ?? null);
    const [sites, setSites] = React.useState(initial?.domains.join('\n') ?? '');
    const [removing, setRemoving] = React.useState(false);
    const utils = hausTrpc.useUtils();
    const save = hausTrpc.browser.saveRoute.useMutation({
        onSuccess: (rule) => {
            utils.browser.readRoute.setData(subject, rule);
            close();
        },
        onError: (error) => {
            setRemoving(false);
            if (error.data?.code !== 'BAD_REQUEST') {
                toast.danger(
                    error.data?.code === 'FORBIDDEN'
                        ? 'Choose a device this Agent can access.'
                        : 'Couldn’t update site restrictions.'
                );
            }
        },
    });
    const domains = [
        ...new Set(
            sites
                .toLowerCase()
                .split(/[\s,]+/u)
                .filter(Boolean)
        ),
    ];
    const invalid = save.error?.data?.code === 'BAD_REQUEST' || domains.length > 100;
    return (
        <>
            <Modal.Header>
                <Modal.Heading>Site restrictions</Modal.Heading>
            </Modal.Header>
            <Modal.Body>
                <div className="flex flex-col gap-4">
                    <TextField
                        value={sites}
                        isInvalid={invalid}
                        onChange={(value) => {
                            setSites(value);
                            save.reset();
                        }}
                        isDisabled={save.isPending}
                    >
                        <Label>Domains</Label>
                        <TextArea
                            autoFocus
                            rows={3}
                            className="resize-none"
                            spellCheck={false}
                            placeholder="example.com"
                            variant="secondary"
                        />
                        {invalid ? (
                            <FieldError>
                                {domains.length > 100
                                    ? 'Use up to 100 domains.'
                                    : 'Enter domains without https:// or paths.'}
                            </FieldError>
                        ) : (
                            <Description>Subdomains included</Description>
                        )}
                    </TextField>
                    <RequiredDevice
                        serverId={subject.serverId}
                        value={computerId}
                        onChange={setDevice}
                        disabled={save.isPending}
                    />
                </div>
            </Modal.Body>
            <Modal.Footer>
                {initial ? (
                    <Button
                        className="me-auto"
                        variant="danger-soft"
                        isDisabled={save.isPending}
                        onPress={() => setRemoving(true)}
                    >
                        Remove
                    </Button>
                ) : null}
                <Button variant="secondary" isDisabled={save.isPending} onPress={close}>
                    Cancel
                </Button>
                <Button
                    isDisabled={invalid || !computerId || !domains.length || save.isPending}
                    isPending={save.isPending && !removing}
                    onPress={() => {
                        if (computerId) {
                            save.mutate({ ...subject, rule: { computerId, domains } });
                        }
                    }}
                >
                    Save
                </Button>
            </Modal.Footer>
            <ConfirmDialog
                heading="Remove site restrictions?"
                body="These sites will be available on other devices."
                confirmLabel="Remove"
                status="danger"
                isOpen={removing}
                isPending={save.isPending}
                onOpenChange={setRemoving}
                onConfirm={() => save.mutate({ ...subject, rule: null })}
            />
        </>
    );
}

function RequiredDevice({
    serverId,
    value,
    onChange,
    disabled,
}: {
    serverId: string;
    value: string | null;
    onChange: (id: string) => void;
    disabled: boolean;
}) {
    const devices = useComputers(serverId);
    return (
        <Select
            fullWidth
            value={value}
            placeholder="Choose device"
            variant="secondary"
            onChange={(key) => {
                if (typeof key === 'string') {
                    onChange(key);
                }
            }}
            isDisabled={disabled || !devices.data?.length}
        >
            <Label>Required device</Label>
            <Select.Trigger>
                <Select.Value />
                <Select.Indicator />
            </Select.Trigger>
            <Select.Popover>
                <ListBox items={devices.data ?? []}>
                    {(device) => (
                        <ListBox.Item id={device.id} textValue={computerLabel(device)}>
                            {computerLabel(device)}
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    )}
                </ListBox>
            </Select.Popover>
            <Description>
                {devices.isError
                    ? 'Couldn’t load devices.'
                    : devices.data?.length === 0
                      ? 'No devices available.'
                      : 'All Chrome sessions use this device.'}
            </Description>
        </Select>
    );
}
