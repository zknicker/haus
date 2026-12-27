import type { Agent, AgentTurnFailureCode, AgentWakePause } from '@haus/api';
import { computerRuntimeCatalog } from '@haus/api';

type FailureKind = AgentWakePause['lastFailure']['kind'];

export function agentWakePauseCopy(
    agent: Pick<Agent, 'desiredRuntimeId' | 'displayName' | 'effectiveRuntimeId'> & {
        wakePause: AgentWakePause;
    },
    { canRestart, now = Date.now() }: { canRestart: boolean; now?: number }
) {
    const { wakePause } = agent;
    const lastError = wakePauseLastError(agent, wakePause);
    return {
        description: [
            `${agent.displayName} failed ${failureCountPhrase(wakePause.failureCount)} in a row: ${lowerFirst(lastError)}`,
            wakePause.nextProbeAt === null
                ? null
                : `${canRestart ? 'Send a message or restart' : 'Send a message'} to try again now.`,
            wakePauseRetryPhrase(wakePause.nextProbeAt, now),
        ]
            .filter(Boolean)
            .join(' '),
        lastError,
        title: 'Paused after repeated failures',
    };
}

export function wakePauseLastError(
    agent: Pick<Agent, 'desiredRuntimeId' | 'effectiveRuntimeId'>,
    wakePause: AgentWakePause
) {
    return wakePauseFailureSentence(
        wakePause.lastFailure,
        runtimeLabel(agent.effectiveRuntimeId ?? agent.desiredRuntimeId)
    );
}

export function wakePauseFailureSentence(
    failure: { code: AgentTurnFailureCode | null; kind: FailureKind },
    runtime = 'the runtime'
) {
    return failure.code
        ? codeSentences[failure.code](runtime)
        : kindSentences[failure.kind](runtime);
}

export function wakePauseRetryPhrase(nextProbeAt: string | null, now = Date.now()) {
    if (nextProbeAt === null) {
        return 'Haus is trying again now…';
    }
    return `Haus will try once more automatically ${relativeFuture(nextProbeAt, now) ?? 'any moment now'}.`;
}

export function wakePauseBannerDescription(nextProbeAt: string | null, now = Date.now()) {
    if (nextProbeAt === null) {
        return 'Retrying now…';
    }
    return `Retrying ${relativeFuture(nextProbeAt, now) ?? 'soon'}. Send a message to retry now.`;
}

export function failureCountPhrase(count: number) {
    if (count === 1) {
        return 'once';
    }
    return count === 2 ? 'twice' : `${count} times`;
}

const codeSentences: Record<AgentTurnFailureCode, (runtime: string) => string> = {
    'authentication-required': (runtime) => `Couldn't sign in to ${runtime}.`,
    'checkout-failed': () => "The repo couldn't be opened.",
    'compaction-failed': () => 'The conversation got too long to compact.',
    'configuration-invalid': () => "The Captain's model settings aren't valid.",
    'context-too-large': () => 'The conversation got too long for the model.',
    'launch-failed': () => "The Captain couldn't launch.",
    'model-unavailable': () => "The model isn't available.",
    'provider-error': () => 'The provider kept erroring.',
    'provider-unavailable': () => 'The provider was unreachable.',
    'rate-limited': () => 'The provider kept hitting its rate limit.',
    'runner-crashed': () => 'The run was cut off by a restart.',
    'runner-credential-failed': () => "The device couldn't hand the Captain its credentials.",
    'runner-replaced': () => 'The run was cut off by a Haus update.',
    'runtime-not-installed': () => "The model isn't set up on this device.",
    'session-resume-rejected': () => "The Captain's session couldn't be resumed.",
    'start-rejected': () => 'The run was refused at start.',
    'turn-stalled': () => 'The run stalled.',
};

const kindSentences: Record<FailureKind, (runtime: string) => string> = {
    authentication: (runtime) => `Couldn't sign in to ${runtime}.`,
    checkout: () => "The repo couldn't be opened.",
    configuration: () => "The Captain's model settings aren't valid.",
    input: () => "The model couldn't accept the Captain's input.",
    'rate-limit': () => 'The provider kept hitting its rate limit.',
    restart: () => 'The run was cut off by a restart.',
    'session-resume': () => "The Captain's session couldn't be resumed.",
    timeout: () => 'The run stalled.',
    transport: () => 'The provider was unreachable.',
    unknown: () => 'Something went wrong running the Captain.',
    update: () => 'The run was cut off by a Haus update.',
};

function runtimeLabel(runtimeId: string) {
    return computerRuntimeCatalog.find(({ id }) => id === runtimeId)?.label ?? 'the runtime';
}

function relativeFuture(value: string, now: number) {
    const minutes = Math.round((new Date(value).getTime() - now) / 60_000);
    if (Number.isNaN(minutes) || minutes < 1) {
        return null;
    }
    if (minutes < 60) {
        return minutes === 1 ? 'in a minute' : `in ${minutes} minutes`;
    }
    const hours = Math.round(minutes / 60);
    if (hours < 24) {
        return hours === 1 ? 'in an hour' : `in ${hours} hours`;
    }
    const days = Math.round(hours / 24);
    return days === 1 ? 'in a day' : `in ${days} days`;
}

function lowerFirst(sentence: string) {
    return sentence.charAt(0).toLowerCase() + sentence.slice(1);
}
