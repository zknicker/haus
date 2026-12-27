import { Alert, Button } from '@heroui/react';
import { AlertCircleIcon, Unlink02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { useSettingsPageOpener } from '../../../hooks/shell/use-settings-opener.ts';
import { useRetryTaskCheckout } from '../../../hooks/tasks/use-retry-task-checkout.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverSettingsSectionRoute } from '../../servers/server-routes.ts';
import { TraceFailure } from '../../turn-trace/turn-trace-call-body.tsx';
import { useMachineLabels } from '../use-task-facts.ts';
import { describeRunFailure, type RunFailureNotice } from './run-failure-notice.ts';
import type { RunFailure } from './work-summary.ts';

export function FailedRunAlert({
    awaitsRepo,
    failure,
    failureKind,
    onShowOutput,
    serverId,
    task,
}: {
    awaitsRepo: boolean;
    failure: RunFailure | null;
    failureKind: string | null;
    onShowOutput: () => void;
    serverId: string;
    task: { computerId: string | null; id: string; model: string | null };
}) {
    const machines = useMachineLabels(serverId);
    const notice = describeRunFailure({
        failure,
        failureKind,
        machineLabel: task.computerId ? (machines.get(task.computerId) ?? null) : null,
        modelId: task.model,
    });
    return (
        <RunFailureAlert
            actions={awaitsRepo ? <CheckoutActions serverId={serverId} taskId={task.id} /> : null}
            notice={notice}
            onShowOutput={onShowOutput}
        />
    );
}

export function RunFailureAlert({
    actions = null,
    notice,
    onShowOutput,
}: {
    actions?: React.ReactNode;
    notice: RunFailureNotice;
    onShowOutput: () => void;
}) {
    const [expanded, setExpanded] = React.useState(false);
    const detailId = React.useId();
    const detail = notice.kind === 'failed' ? notice.detail : null;
    return (
        <Alert className="max-w-(--chat-card-width)" data-run-failure={notice.kind}>
            <Alert.Indicator>
                <Icon
                    aria-hidden="true"
                    icon={notice.kind === 'connection' ? Unlink02Icon : AlertCircleIcon}
                    size={16}
                />
            </Alert.Indicator>
            <Alert.Content>
                <Alert.Title>{notice.title}</Alert.Title>
                {notice.description ? (
                    <Alert.Description>{notice.description}</Alert.Description>
                ) : null}
            </Alert.Content>
            {notice.kind === 'connection' ? (
                <ConnectAction />
            ) : notice.kind === 'checkout' ? (
                actions
            ) : detail ? (
                <Button
                    aria-controls={expanded ? detailId : undefined}
                    aria-expanded={expanded}
                    onPress={() => setExpanded((current) => !current)}
                    size="sm"
                    variant="ghost"
                >
                    {expanded ? 'Hide' : 'Show'}
                </Button>
            ) : notice.showsOutput ? (
                <Button onPress={onShowOutput} size="sm" variant="ghost">
                    Show
                </Button>
            ) : null}
            {detail && expanded ? (
                <div className="run-failure__detail" id={detailId}>
                    <TraceFailure failure={{ exitCode: null, message: detail }} />
                </div>
            ) : null}
        </Alert>
    );
}

function CheckoutActions({ serverId, taskId }: { serverId: string; taskId: string }) {
    const { isRetrying, retry } = useRetryTaskCheckout({ serverId, taskId });
    return (
        <div className="flex shrink-0 items-center gap-1">
            <Button
                isDisabled={isRetrying}
                onPress={() => retry({ withoutRepo: true })}
                size="sm"
                variant="ghost"
            >
                Start without repo
            </Button>
            <Button
                isDisabled={isRetrying}
                onPress={() => retry({ withoutRepo: false })}
                size="sm"
                variant="secondary"
            >
                Retry
            </Button>
        </div>
    );
}

function ConnectAction() {
    const { server } = useServerContext();
    const openSettingsPage = useSettingsPageOpener();
    return (
        <Button
            onPress={() => openSettingsPage(serverSettingsSectionRoute(server.slug, 'models'))}
            size="sm"
            variant="ghost"
        >
            Connect
        </Button>
    );
}
