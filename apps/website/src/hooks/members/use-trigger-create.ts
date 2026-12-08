import type { GithubTriggerConfigInput, Trigger, TriggerSecretResult } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function useTriggerCreate(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const mutation = hausTrpc.trigger.create.useMutation({
        onSuccess: () => utils.trigger.list.invalidate({ agentId, serverId }),
    });

    return {
        ...mutation,
        create: async (input: {
            instruction?: string;
            kind: 'webhook';
            title: string;
        }): Promise<TriggerSecretResult> => {
            const result = await mutation.mutateAsync({ ...input, agentId, serverId });
            if (!('secret' in result)) {
                throw new Error('A webhook create answered without its secret.');
            }
            return result;
        },
        createGithub: async (input: {
            github: GithubTriggerConfigInput;
            instruction?: string;
            title: string;
        }): Promise<Trigger> => {
            const result = await mutation.mutateAsync({
                ...input,
                agentId,
                kind: 'github',
                serverId,
            });
            return result.trigger;
        },
    };
}
