import { toast } from '@heroui/react';
import { useUpdateIssue } from '../../hooks/issues/use-issue-mutations.ts';

export function useIssuePatch() {
    return useUpdateIssue(showIssueUpdateError);
}

export function showIssueUpdateError(error: { message: string }) {
    toast.danger('Issue update failed', { description: error.message });
}
