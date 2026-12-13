import type { BuiltInConnection } from '../built-in-connections/built-in-connection.ts';
import { tombstoneGithubInstallations } from './installation-removal.ts';
import { problemWakes } from './trigger-problems.ts';

export const githubConnection: BuiltInConnection = {
    preset: 'github',
    connectionDeleted: async (tx, { connectionId, now, serverId }) =>
        problemWakes(
            serverId,
            await tombstoneGithubInstallations(tx, { now, scope: { connectionId }, serverId })
        ),
};
