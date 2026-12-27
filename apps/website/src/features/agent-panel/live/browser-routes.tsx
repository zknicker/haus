import { Button, Input, Label, TextField, toast } from '@heroui/react';
import * as React from 'react';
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
export function BrowserRoutes({ agentId, server }: { agentId: string; server: ServerDetail }) {
    const subject = { agentId, serverId: server.id };
    const devices = useComputers(server.id);
    const current = hausTrpc.browser.readRoute.useQuery(subject, queryPolicy.syncedSnapshot);
    const [editing, setEditing] = React.useState(false);
    const rule = current.data;
    const assigned = devices.data?.find((device) => device.id === rule?.computerId);
    if (current.isError) {
        return <p role="alert">Couldn’t load site restrictions.</p>;
    }
    if (rule === undefined) {
        return null;
    }
    if (editing) {
        return <RouteForm subject={subject} initial={rule} close={() => setEditing(false)} />;
    }
    return (
        <div className="flex flex-col items-center gap-2">
            {rule ? (
                <p className="text-muted text-center text-sm wrap-anywhere">
                    {assigned ? computerLabel(assigned) : 'Assigned device'} only ·{' '}
                    {rule.domains.join(', ')}
                </p>
            ) : null}
            {server.role === 'admin' || server.role === 'owner' ? (
                <Button variant="ghost" size="sm" onPress={() => setEditing(true)}>
                    Site restrictions
                </Button>
            ) : null}
        </div>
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
        <div className="bg-surface flex w-full flex-col gap-3 rounded-xl p-4">
            <TextField value={sites} onChange={setSites}>
                <Label>Sites that require a device</Label>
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
                For this Agent, Haus blocks these domains and their subdomains in shared tabs. All
                Chrome commands use this device. If it’s offline, Chrome stays unavailable.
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
