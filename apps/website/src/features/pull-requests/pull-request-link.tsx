import type * as React from 'react';
import { Link, useParams } from 'react-router-dom';
import { pullRequestDestination } from './pull-request-destination.ts';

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
    return route ? (
        <Link {...props} to={route}>
            {children}
        </Link>
    ) : (
        <a {...props} href={url} rel="noreferrer" target="_blank">
            {children}
        </a>
    );
}
