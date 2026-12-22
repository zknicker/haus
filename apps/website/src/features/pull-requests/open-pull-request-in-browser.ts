import { toast } from '@heroui/react';
import { openSystemBrowserLink } from '../../lib/open-external-link.ts';

export function openPullRequestInBrowser(url: string) {
    openSystemBrowserLink(url).catch(() => toast.danger('Could not open the pull request'));
}
