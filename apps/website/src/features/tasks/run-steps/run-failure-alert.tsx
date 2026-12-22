import { Alert, Button } from '@heroui/react';
import { AlertCircleIcon, Unlink02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import { useOptionalDesktopTabs } from '../../../hooks/desktop-tabs/desktop-tabs-context.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { serverSettingsSectionRoute } from '../../servers/server-routes.ts';
import { TraceFailure } from '../../turn-trace/turn-trace-call-body.tsx';
import { useMachineLabels } from '../use-task-facts.ts';
import { describeRunFailure, type RunFailureNotice } from './run-failure-notice.ts';
import type { RunFailure } from './work-summary.ts';

export function FailedRunAlert({
    failure,
    failureKind,
    onShowOutput,
    serverId,
    task,
}: {
    failure: RunFailure | null;
    failureKind: string | null;
    onShowOutput: () => void;
    serverId: string;
    task: { computerId: string | null; model: string | null };
}) {
    const machines = useMachineLabels(serverId);
    const notice = describeRunFailure({
        failure,
        failureKind,
        machineLabel: task.computerId ? (machines.get(task.computerId) ?? null) : null,
        modelId: task.model,
    });
    return <RunFailureAlert notice={notice} onShowOutput={onShowOutput} />;
}

export function RunFailureAlert({
    notice,
    onShowOutput,
}: {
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

function ConnectAction() {
    const { server } = useServerContext();
    const navigate = useNavigate();
    const tabs = useOptionalDesktopTabs();
    const open = () => {
        const path = serverSettingsSectionRoute(server.slug, 'models');
        if (tabs) {
            tabs.openTab(null, { kind: 'app', path }, { background: false });
        } else {
            navigate(path);
        }
    };
    return (
        <Button onPress={open} size="sm" variant="ghost">
            Connect
        </Button>
    );
}
