import type { PullRequestCheck, PullRequestPage } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import { Button, toast } from '@heroui/react';
import {
    CancelCircleIcon,
    CheckmarkCircle02Icon,
    CircleIcon,
    MinusSignCircleIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { openExternalLink } from '../../lib/open-external-link.ts';
import { IssueSection } from '../issues/issue-sections.tsx';
import { MissingPartNote } from './missing-part-note.tsx';
import { failingCheckMessage, quietChecksLabel } from './pull-request-model.ts';
import { QuietGroup } from './quiet-group.tsx';
import { type OwningTask, SendToTaskButton } from './send-to-task-button.tsx';

const checkMarks = {
    failing: { icon: CancelCircleIcon, label: 'Failing', tone: 'text-danger' },
    passing: { icon: CheckmarkCircle02Icon, label: 'Passed', tone: 'text-success' },
    pending: { icon: CircleIcon, label: 'Running', tone: 'text-warning' },
    skipped: { icon: MinusSignCircleIcon, label: 'Skipped', tone: 'text-muted' },
} as const;

export function PullRequestChecks({
    checks,
    isMissing,
    task,
    url,
}: Pick<PullRequestPage, 'checks'> & {
    isMissing: boolean;
    task: OwningTask | null;
    url: string;
}) {
    if (checks.length === 0 && !isMissing) {
        return null;
    }
    const loud = checks.filter(({ state }) => state === 'failing' || state === 'pending');
    const quiet = checks.filter((check) => !loud.includes(check));
    return (
        <IssueSection title="Checks">
            {isMissing ? <MissingPartNote /> : null}
            {loud.length > 0 ? <CheckList checks={loud} task={task} url={url} /> : null}
            {quiet.length > 0 ? (
                <QuietGroup label={quietChecksLabel(quiet)}>
                    <CheckList checks={quiet} task={null} url={url} />
                </QuietGroup>
            ) : null}
        </IssueSection>
    );
}

function CheckList({
    checks,
    task,
    url,
}: {
    checks: readonly PullRequestCheck[];
    task: OwningTask | null;
    url: string;
}) {
    return (
        <ListView aria-label="Checks" className="task-list" variant="secondary">
            {checks.map((check) => (
                <ListView.Item id={check.id} key={check.id} textValue={check.name}>
                    <ListView.ItemContent>
                        <Icon
                            aria-label={checkMarks[check.state].label}
                            className={checkMarks[check.state].tone}
                            icon={checkMarks[check.state].icon}
                            size={16}
                        />
                        <span className="flex min-w-0 flex-col">
                            <ListView.Title className="min-w-0">{check.name}</ListView.Title>
                            {check.summary ? (
                                <ListView.Description>{check.summary}</ListView.Description>
                            ) : null}
                        </span>
                    </ListView.ItemContent>
                    <ListView.ItemAction>
                        {check.state === 'failing' && task ? (
                            <SendToTaskButton
                                message={failingCheckMessage(url, check)}
                                task={task}
                            />
                        ) : null}
                        {check.url ? (
                            <CheckDetailsButton name={check.name} url={check.url} />
                        ) : null}
                    </ListView.ItemAction>
                </ListView.Item>
            ))}
        </ListView>
    );
}

function CheckDetailsButton({ name, url }: { name: string; url: string }) {
    return (
        <Button
            aria-label={`Details of ${name}`}
            onPress={() =>
                void openExternalLink(url).catch(() => toast.danger('Could not open the check'))
            }
            size="sm"
            variant="ghost"
        >
            Details
        </Button>
    );
}
