import { ItemCard, ItemCardGroup } from '@heroui-pro/react';
import { Button, Dropdown, Input, Label, Separator, toast } from '@heroui/react';
import { Cancel01Icon, MoreHorizontalIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { AddButton } from '../../../components/ui/add-button.tsx';
import { ConfirmDialog } from '../../../components/ui/confirm-dialog.tsx';
import { IconAction } from '../../../components/ui/icon-action.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import { useComputers } from '../../../hooks/servers/use-computers.ts';
import { hausTrpc, type HausOutputs } from '../../../lib/haus-server.tsx';
import { queryPolicy } from '../../../lib/query-policy.ts';
import { computerLabel } from '../../computers/presentation.ts';
import { SettingsEmptyRow } from '../layout/settings-empty.tsx';
import { SettingsFact } from '../layout/settings-text.tsx';
import { BrowserChoice } from './browser-choice.tsx';
import { SiteIcon } from './site-icon.tsx';

type Rule = HausOutputs['browser']['listSites'][number];
interface Device {
    id: string;
    label: string;
}

export function SiteRestrictions({
    serverId,
    canManage,
}: {
    serverId: string;
    canManage: boolean;
}) {
    const current = hausTrpc.browser.listSites.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, refetchOnMount: 'always' }
    );
    const devices = useComputers(serverId);
    const options = (devices.data ?? []).map((device) => ({
        id: device.id,
        label: computerLabel(device),
    }));
    const [draft, setDraft] = React.useState<string | null>(null);
    const [removing, setRemoving] = React.useState<Rule | null>(null);
    const utils = hausTrpc.useUtils();
    const save = hausTrpc.browser.setSite.useMutation({
        onSuccess: async (rules) => {
            await utils.browser.listSites.cancel({ serverId });
            utils.browser.listSites.setData({ serverId }, rules);
            setDraft(null);
            setRemoving(null);
        },
        onError: (error) => {
            setRemoving(null);
            toast.danger(
                error.data?.code === 'BAD_REQUEST'
                    ? 'Enter a domain like example.com.'
                    : error.data?.code === 'CONFLICT'
                      ? error.message
                      : 'Couldn’t update site restrictions.'
            );
            void utils.browser.listSites.invalidate({ serverId });
        },
    });
    const rules = current.data;
    const adding = canManage && draft !== null;
    return (
        <ItemCardGroup variant="transparent">
            <ItemCardGroup.Header>
                <ItemCardGroup.Title>Site restrictions</ItemCardGroup.Title>
                {canManage && rules && !adding ? (
                    <AddButton
                        label="Add site restriction"
                        isDisabled={save.isPending || !options.length}
                        onPress={() => setDraft('')}
                    />
                ) : null}
            </ItemCardGroup.Header>
            <ItemCardGroup>
                {rules?.map((rule, index) => (
                    <React.Fragment key={rule.domain}>
                        {index > 0 ? <Separator /> : null}
                        <SiteRow
                            serverId={serverId}
                            rule={rule}
                            options={options}
                            canManage={canManage}
                            disabled={save.isPending || adding}
                            remove={() => setRemoving(rule)}
                            change={(computerId) =>
                                save.mutate({
                                    serverId,
                                    domain: rule.domain,
                                    previous: rule.computerId,
                                    computerId,
                                })
                            }
                        />
                    </React.Fragment>
                ))}
                {adding ? (
                    <>
                        {rules?.length ? <Separator /> : null}
                        <NewSite
                            options={options}
                            disabled={save.isPending}
                            draft={draft}
                            setDraft={setDraft}
                            choose={(computerId) =>
                                save.mutate({
                                    serverId,
                                    computerId,
                                    domain: draft.trim(),
                                    previous: null,
                                })
                            }
                        />
                    </>
                ) : null}
                {!adding && !rules?.length ? (
                    <SettingsEmptyRow>
                        {emptyText(devices, canManage, current.isError, !!rules)}
                    </SettingsEmptyRow>
                ) : null}
            </ItemCardGroup>
            <ConfirmDialog
                heading={`Remove restriction for ${removing?.domain}?`}
                body="Agents will be able to open this site on other devices."
                confirmLabel="Remove"
                status="danger"
                isOpen={!!removing}
                isPending={save.isPending}
                onOpenChange={(open) => {
                    if (!open) {
                        setRemoving(null);
                    }
                }}
                onConfirm={() => {
                    if (removing) {
                        save.mutate({
                            serverId,
                            domain: removing.domain,
                            previous: removing.computerId,
                            computerId: null,
                        });
                    }
                }}
            />
        </ItemCardGroup>
    );
}

function SiteRow({
    serverId,
    rule,
    options,
    canManage,
    disabled,
    change,
    remove,
}: {
    serverId: string;
    rule: Rule;
    options: Device[];
    canManage: boolean;
    disabled: boolean;
    change: (id: string) => void;
    remove: () => void;
}) {
    const device = options.find((option) => option.id === rule.computerId);
    const missing = { id: rule.computerId, label: 'Unavailable device', disabled: true };
    return (
        <ItemCard className="flex-wrap">
            <ItemCard.Content className="min-w-36">
                <ItemCard.Title className="flex min-w-0 items-center gap-2">
                    <SiteIcon
                        serverId={serverId}
                        domain={rule.domain}
                        computerId={rule.computerId}
                    />
                    <span className="truncate" title={rule.domain}>
                        {rule.domain}
                    </span>
                </ItemCard.Title>
            </ItemCard.Content>
            <ItemCard.Action className="flex min-w-0 shrink items-center gap-2">
                {canManage ? (
                    <>
                        <BrowserChoice
                            label={`Device for ${rule.domain}`}
                            value={rule.computerId}
                            options={device ? options : [missing, ...options]}
                            isDisabled={disabled || !options.length}
                            onChange={change}
                        />
                        <Dropdown>
                            <Button
                                aria-label={`Options for ${rule.domain}`}
                                isDisabled={disabled}
                                isIconOnly
                                size="sm"
                                variant="ghost"
                            >
                                <Icon aria-hidden="true" icon={MoreHorizontalIcon} size={16} />
                            </Button>
                            <Dropdown.Popover placement="bottom end">
                                <Dropdown.Menu>
                                    <Dropdown.Item
                                        id="remove"
                                        variant="danger"
                                        textValue="Remove restriction"
                                        onAction={remove}
                                    >
                                        <Label>Remove restriction</Label>
                                    </Dropdown.Item>
                                </Dropdown.Menu>
                            </Dropdown.Popover>
                        </Dropdown>
                    </>
                ) : (
                    <SettingsFact className="truncate">
                        {device?.label ?? 'Assigned device'}
                    </SettingsFact>
                )}
            </ItemCard.Action>
        </ItemCard>
    );
}

function NewSite({
    options,
    disabled,
    draft,
    setDraft,
    choose,
}: {
    options: Device[];
    disabled: boolean;
    draft: string;
    setDraft: (value: string | null) => void;
    choose: (id: string) => void;
}) {
    return (
        <ItemCard className="flex-wrap">
            <ItemCard.Content className="min-w-36">
                <Input
                    autoFocus
                    aria-label="Website"
                    placeholder="example.com"
                    spellCheck={false}
                    autoCapitalize="none"
                    variant="secondary"
                    value={draft}
                    disabled={disabled}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape' && !disabled) {
                            setDraft(null);
                        }
                    }}
                />
            </ItemCard.Content>
            <ItemCard.Action className="flex min-w-0 shrink items-center gap-2">
                <BrowserChoice
                    label="Device"
                    value={null}
                    options={options}
                    isDisabled={disabled || !draft.trim()}
                    onChange={choose}
                />
                <IconAction
                    icon={Cancel01Icon}
                    label="Cancel"
                    isDisabled={disabled}
                    onPress={() => setDraft(null)}
                />
            </ItemCard.Action>
        </ItemCard>
    );
}

function emptyText(
    devices: ReturnType<typeof useComputers>,
    canManage: boolean,
    failed: boolean,
    loaded: boolean
) {
    if (failed) {
        return 'Couldn’t load site restrictions.';
    }
    if (devices.isError) {
        return 'Couldn’t load devices.';
    }
    if (devices.data?.length === 0 && canManage) {
        return 'Attach a device to restrict sites.';
    }
    return loaded ? 'No restricted sites' : 'Loading…';
}
