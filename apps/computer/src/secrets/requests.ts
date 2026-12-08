import {
    type ComputerSecretsRequest,
    type ComputerSecretsResult,
    computerSecretsRequestSchema,
    computerSecretsResultSchema,
} from '@haus/api';
import { type EffectRuntime, tracePromise } from '@haus/effect';
import { reportStateError } from '../computer-report.ts';
import { loginKeychain } from './keychain.ts';
import { installSecretsRuntime } from './runtime.ts';
import {
    connectSecrets,
    disconnectSecrets,
    refreshSecretItems,
    type SecretsHost,
} from './store.ts';

const queues = new Map<string, Promise<unknown>>();

export function handleComputerSecretsRequest(
    frame: unknown,
    input: {
        dataRoot: string;
        refreshReport(): Promise<void>;
        runtime: EffectRuntime<never>;
        send(frame: unknown): boolean;
        serverId: string;
        track<T>(work: Promise<T>): Promise<T>;
    }
): boolean {
    const parsed = computerSecretsRequestSchema.safeParse(frame);
    if (!parsed.success) {
        return false;
    }
    const host = computerSecretsHost(input.dataRoot, input.serverId);
    const previous = queues.get(input.serverId) ?? Promise.resolve();
    const work = previous
        .then(() => runComputerSecretsRequest(host, parsed.data, input.runtime))
        .then(async (result) => {
            input.send(result);
            await input.refreshReport();
        })
        .catch(reportStateError);
    queues.set(input.serverId, work);
    void input.track(work);
    return true;
}

export function computerSecretsHost(dataRoot: string, serverId: string): SecretsHost {
    return {
        dataRoot,
        installRuntime: (root) => installSecretsRuntime(root),
        keychain: loginKeychain(),
        serverId,
    };
}

export async function runComputerSecretsRequest(
    host: SecretsHost,
    request: ComputerSecretsRequest,
    runtime: EffectRuntime<never>
): Promise<ComputerSecretsResult> {
    try {
        const result = await tracePromise(
            runtime,
            'haus.computer_secrets.operation',
            {
                'haus.operation': `computer_secrets.${request.operation.kind}`,
                'haus.request.id': request.requestId,
            },
            () => {
                const { operation } = request;
                switch (operation.kind) {
                    case 'connect':
                        return connectSecrets(host, operation);
                    case 'refresh-items':
                        return refreshSecretItems(host, operation);
                    case 'disconnect':
                        return disconnectSecrets(host);
                    default: {
                        const exhaustive: never = operation;
                        return exhaustive;
                    }
                }
            },
            request.traceContext
        );
        return computerSecretsResultSchema.parse({
            requestId: request.requestId,
            result,
            type: 'computer-secrets-result',
        });
    } catch (error) {
        const message = error instanceof Error ? error.message : 'The Secrets request failed.';
        return computerSecretsResultSchema.parse({
            error:
                message
                    .replaceAll(/ops_[A-Za-z0-9+/=_-]+/g, '[token]')
                    .trim()
                    .slice(0, 500) || 'The Secrets request failed.',
            requestId: request.requestId,
            type: 'computer-secrets-result',
        });
    }
}
