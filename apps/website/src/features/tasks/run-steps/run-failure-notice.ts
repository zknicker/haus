import { modelProviderFor, modelProviderNames } from '@haus/api';
import type { RunFailure } from './work-summary.ts';

export type RunFailureNotice =
    | {
          readonly description: string | null;
          readonly kind: 'checkout';
          readonly title: string;
      }
    | {
          readonly description: string;
          readonly kind: 'connection';
          readonly title: string;
      }
    | {
          readonly description: string | null;
          readonly detail: string | null;
          readonly kind: 'failed';
          readonly showsOutput: boolean;
          readonly title: string;
      };

const checkoutTitle = 'Repo could not be opened';

export function describeRunFailure(input: {
    failure: RunFailure | null;
    failureKind: string | null;
    machineLabel: string | null;
    modelId: string | null;
}) {
    const { failure, machineLabel, modelId } = input;
    if (input.failureKind === 'authentication' && modelId) {
        const providerName = modelProviderNames[modelProviderFor(modelId)];
        const place = machineLabel ? ` on ${machineLabel}` : '';
        const notice: RunFailureNotice = {
            description: `${providerName} is disconnected${place}.`,
            kind: 'connection',
            title: 'Agent could not reply',
        };
        return notice;
    }
    if (input.failureKind === 'checkout') {
        const title = failure?.reason ?? checkoutTitle;
        const notice: RunFailureNotice = {
            description: failure?.detail?.slice(title.length + 1).trim() || null,
            kind: 'checkout',
            title,
        };
        return notice;
    }
    const step = failure?.step ?? null;
    const notice: RunFailureNotice = {
        description: step ? `Stopped at ${step.label}.` : null,
        detail: failure?.detail ?? null,
        kind: 'failed',
        showsOutput: step !== null,
        title: failure?.reason ?? 'The run failed',
    };
    return notice;
}
