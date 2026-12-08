import type { GithubAccount } from '@haus/api';
import * as z from 'zod';
import { GithubApiError, type GithubApiTransport, githubRequest } from './github-api.ts';

export interface GithubUser {
    id: number;
    login: string;
}

const userSchema = z.object({ id: z.number().int().positive(), login: z.string().min(1) });
const membershipSchema = z.object({ role: z.string(), state: z.string() });

export async function readGithubUser(
    transport: GithubApiTransport | undefined,
    token: string
): Promise<GithubUser> {
    const response = await githubRequest(
        { credential: { kind: 'user', token }, path: '/user' },
        transport
    );
    return userSchema.parse(response.body);
}

// WARNING: Seeing an installation proves nothing: members and collaborators can see it too.
export async function ownsGithubAccount(
    transport: GithubApiTransport | undefined,
    token: string,
    user: GithubUser,
    account: GithubAccount
): Promise<boolean> {
    if (account.type === 'User') {
        return account.id === user.id;
    }
    try {
        const response = await githubRequest(
            {
                credential: { kind: 'user', token },
                path: `/user/memberships/orgs/${encodeURIComponent(account.login)}`,
            },
            transport
        );
        const membership = membershipSchema.parse(response.body);
        return membership.state === 'active' && membership.role === 'admin';
    } catch (cause) {
        if (cause instanceof GithubApiError && cause.failure !== 'retryable') {
            if (cause.status === 401) {
                throw cause;
            }
            return false;
        }
        throw cause;
    }
}
