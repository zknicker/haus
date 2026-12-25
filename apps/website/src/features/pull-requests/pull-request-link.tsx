import type * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { pullRequestDestination } from './pull-request-destination.ts';
import { usePullRequestPanel } from './pull-request-panel.ts';

export function PullRequestLink({
    children,
    url,
    ...props
}: Pick<React.ComponentProps<'a'>, 'aria-label' | 'className'> & {
    children: React.ReactNode;
    url: string;
}) {
    const { slug } = useParams();
    const route = pullRequestDestination(url, slug);
    const showInPanel = usePullRequestPanel();
    return route ? (
        <Link
            {...props}
            onClick={(event) => {
                if (showInPanel(url)) {
                    event.preventDefault();
                }
            }}
            to={route}
        >
            {children}
        </Link>
    ) : (
        <a {...props} href={url} rel="noreferrer" target="_blank">
            {children}
        </a>
    );
}
