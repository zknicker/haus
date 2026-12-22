import type { GithubTriggerConfigInput, Trigger } from '@haus/api';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useInstantWrite } from '../../lib/instant-write.ts';
import { triggerShown } from './trigger-shown.ts';

export interface TriggerPatch {
    github?: GithubTriggerConfigInput;
    instruction?: string | null;
    title?: string;
}

export function useTriggerUpdate(serverId: string, agentId: string) {
    const utils = hausTrpc.useUtils();
    const { error, write } = useInstantWrite('inline');

    return {
        error,
        update: async (triggerId: string, patch: TriggerPatch) => {
            const outcome = await write({
                field: patch.github ? 'github' : 'text',
                record: `trigger:${triggerId}`,
                send: () => utils.client.trigger.update.mutate({ ...patch, serverId, triggerId }),
                shows: triggerShown(serverId, triggerId, (trigger) => patched(trigger, patch)),
            });
            if (outcome.saved) {
                void utils.trigger.history.invalidate({ agentId, serverId });
            }
            return outcome;
        },
    };
}

function patched(trigger: Trigger, { github, ...text }: TriggerPatch) {
    const next = { ...trigger, ...text };
    return github && next.kind === 'github'
        ? { ...next, github: { ...next.github, ...github } }
        : next;
}
