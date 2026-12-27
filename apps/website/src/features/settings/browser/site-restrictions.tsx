import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, FieldError, Label, Separator, TextArea, TextField, toast } from '@heroui/react';
import * as React from 'react';
import { AddButton } from '../../../components/ui/add-button.tsx';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { hausTrpc, type HausOutputs } from '../../../lib/haus-server.tsx';
import { queryPolicy } from '../../../lib/query-policy.ts';
import { computerLabel } from '../../computers/presentation.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { SettingsFact } from '../layout/settings-text.tsx';
import { BrowserChoice } from './browser-choice.tsx';

type Rule = NonNullable<HausOutputs['browser']['readRoute']>;

export function SiteRestrictions({
    serverId,
    canManage,
}: {
    serverId: string;
    canManage: boolean;
}) {
    const current = hausTrpc.browser.readRoute.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, refetchOnMount: 'always' }
    );
    const [editing, setEditing] = React.useState<Rule | null | undefined>(undefined);
    const rule = current.data;
    if (editing !== undefined && canManage) {
        return (
            <RestrictionEditor
                serverId={serverId}
                initial={editing}
                close={() => setEditing(undefined)}
            />
        );
    }
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Site restrictions</ItemCardGroup.Title>
                {canManage && rule !== undefined ? (
                    rule ? (
                        <Button size="sm" variant="ghost" onPress={() => setEditing(rule)}>
                            Edit
                        </Button>
                    ) : (
                        <AddButton label="Add site restriction" onPress={() => setEditing(null)} />
                    )
                ) : null}
            </ItemCardGroup.Header>
            <ItemCardGroup>
                {rule ? (
                    <SavedRule serverId={serverId} rule={rule} canManage={canManage} />
                ) : rule === null ? (
                    <SettingsEmptyRow>No restricted sites</SettingsEmptyRow>
                ) : current.isError ? (
                    <SettingsEmptyRow>Couldn’t load site restrictions.</SettingsEmptyRow>
                ) : null}
            </ItemCardGroup>
        </ItemCardGroup>
    );
}

function SavedRule({
    serverId,
    rule,
    canManage,
}: {
    serverId: string;
    rule: Rule;
    canManage: boolean;
}) {
    const devices = useComputers(serverId);
    const device = devices.data?.find(({ id }) => id === rule.computerId);
    return (
        <>
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Required device</ItemCard.Title>
                    <ItemCard.Description className="whitespace-normal">
                        All Agents use this device for Chrome.
                    </ItemCard.Description>
                </ItemCard.Content>
                <ItemCard.Action className="min-w-0 shrink">
                    <SettingsFact className="truncate">
                        {device
                            ? computerLabel(device)
                            : devices.isPending
                              ? null
                              : canManage
                                ? 'Device unavailable'
                                : 'Assigned device'}
                    </SettingsFact>
                </ItemCard.Action>
            </ItemCard>
            <Separator />
            <ItemCard>
                <ItemCard.Content>
                    <ItemCard.Title>Domains</ItemCard.Title>
                    <ItemCard.Description>Includes subdomains</ItemCard.Description>
                </ItemCard.Content>
                <ItemCard.Action className="max-w-1/2 min-w-0 shrink">
                    <SettingsFact className="text-end wrap-anywhere whitespace-normal">
                        {rule.domains.join(', ')}
                    </SettingsFact>
                </ItemCard.Action>
            </ItemCard>
        </>
    );
}

function RestrictionEditor({
    serverId,
    initial,
    close,
}: {
    serverId: string;
    initial: Rule | null;
    close: () => void;
}) {
    const devices = useComputers(serverId);
    const [computerId, setDevice] = React.useState(initial?.computerId ?? null);
    const [sites, setSites] = React.useState(initial?.domains.join('\n') ?? '');
    const [removing, setRemoving] = React.useState(false);
    const utils = hausTrpc.useUtils();
    const save = hausTrpc.browser.saveRoute.useMutation({
        onSuccess: (rule) => {
            utils.browser.readRoute.setData({ serverId }, rule);
            close();
        },
        onError: (error) => {
            setRemoving(false);
            if (error.data?.code !== 'BAD_REQUEST') {
                toast.danger(
                    error.data?.code === 'NOT_FOUND'
                        ? 'Choose a device on this Server.'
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
    const selected = devices.data?.some(({ id }) => id === computerId);
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Site restrictions</ItemCardGroup.Title>
            </ItemCardGroup.Header>
            <ItemCardGroup>
                <RequiredDevice
                    devices={devices}
                    value={selected ? computerId : null}
                    disabled={save.isPending}
                    onChange={setDevice}
                />
                <Separator />
                <ItemCard>
                    <ItemCard.Content>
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
                                spellCheck={false}
                                placeholder="example.com"
                                variant="secondary"
                                className="resize-none"
                            />
                            {invalid ? (
                                <FieldError>
                                    {domains.length > 100
                                        ? 'Use up to 100 domains.'
                                        : 'Enter domains without https:// or paths.'}
                                </FieldError>
                            ) : (
                                <ItemCard.Description>Includes subdomains</ItemCard.Description>
                            )}
                        </TextField>
                    </ItemCard.Content>
                </ItemCard>
            </ItemCardGroup>
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
                {initial ? (
                    <Button
                        size="sm"
                        variant="danger-soft"
                        isDisabled={save.isPending}
                        onPress={() => setRemoving(true)}
                    >
                        Remove restrictions
                    </Button>
                ) : null}
                <div className="ms-auto flex items-center gap-2">
                    <Button size="sm" variant="ghost" isDisabled={save.isPending} onPress={close}>
                        Cancel
                    </Button>
                    <Button
                        size="sm"
                        isPending={save.isPending && !removing}
                        isDisabled={!selected || invalid || !domains.length || save.isPending}
                        onPress={() => {
                            if (computerId) {
                                save.mutate({ serverId, rule: { computerId, domains } });
                            }
                        }}
                    >
                        Save
                    </Button>
                </div>
            </div>
            <ConfirmDialog
                heading="Remove site restrictions?"
                body="All Agents will be able to open these sites on other devices."
                confirmLabel="Remove"
                status="danger"
                isOpen={removing}
                isPending={save.isPending}
                onOpenChange={setRemoving}
                onConfirm={() => save.mutate({ serverId, rule: null })}
            />
        </ItemCardGroup>
    );
}

function RequiredDevice({
    devices,
    value,
    disabled,
    onChange,
}: {
    devices: ReturnType<typeof useComputers>;
    value: string | null;
    disabled: boolean;
    onChange: (id: string) => void;
}) {
    return (
        <ItemCard className="flex-wrap">
            <ItemCard.Content className="min-w-48">
                <ItemCard.Title>Required device</ItemCard.Title>
                <ItemCard.Description className="whitespace-normal">
                    {devices.isError
                        ? 'Couldn’t load devices.'
                        : devices.data?.length === 0
                          ? 'No devices attached.'
                          : 'All Agents use this device for Chrome.'}
                </ItemCard.Description>
            </ItemCard.Content>
            <ItemCard.Action className="min-w-0 shrink">
                <BrowserChoice
                    label="Device"
                    isDisabled={disabled || !devices.data?.length}
                    value={value}
                    onChange={onChange}
                    options={(devices.data ?? []).map((device) => ({
                        id: device.id,
                        label: computerLabel(device),
                    }))}
                />
            </ItemCard.Action>
        </ItemCard>
    );
}
