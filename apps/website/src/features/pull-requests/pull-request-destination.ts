import { parseGithubPullRequestUrl } from '@haus/api';
import { pullRequestRoute } from '../servers/server-routes.ts';

export function pullRequestDestination(url: string, slug: string | undefined) {
    const pull = parseGithubPullRequestUrl(url);
    return pull && slug ? pullRequestRoute(slug, pull) : null;
}
