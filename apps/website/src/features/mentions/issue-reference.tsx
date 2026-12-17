import { Chip } from '@heroui/react';
import { Task01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { useIssueList } from '../../hooks/issues/use-issue-list.ts';
import { useOpenIssue } from '../issues/use-open-issue.ts';

export function IssueReference({ code, serverId }: { code: string; serverId: string }) {
    const { data } = useIssueList(serverId, {});
    const issue = data?.find((item) => item.code === code);
    const open = useOpenIssue();
    if (!issue) {
        return code;
    }
    return (
        <button
            type="button"
            className="reference-chip-trigger inline-flex max-w-full align-middle"
            aria-label={`Open issue ${code}`}
            title={issue.title}
            onClick={() => open(issue)}
        >
            <Chip
                className="reference-chip max-w-full align-middle whitespace-nowrap"
                size="md"
                variant="tertiary"
            >
                <Icon
                    aria-hidden="true"
                    className="reference-chip__mark"
                    icon={Task01Icon}
                    size={18}
                />
                <Chip.Label>{code}</Chip.Label>
            </Chip>
        </button>
    );
}
