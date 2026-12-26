import { type EffectRuntime, settle } from '@haus/effect';
import { Scope } from 'effect';
import type { AgentDelivery } from './agent-delivery/delivery.ts';
import { startInvocationRetentionSweep } from './agent-invocations/invocation-retention.ts';
import { startArtifactRetentionSweep } from './artifacts/retention.ts';
import type { ArtifactStorage } from './artifacts/storage.ts';
import type { AttachmentRoot } from './attachments/attachment-root.ts';
import { startUnusedUploadRetentionSweep } from './attachments/unused-upload-retention.ts';
import type { BootSweep, SweepTimers } from './boot-sweep.ts';
import { startStaleClaimSweep } from './claims/close-stale-claims.ts';
import type { GithubDelivery, GithubIngestOutcome } from './github/delivery-ingest.ts';
import { startGithubDeliveryRecovery } from './github/delivery-recovery.ts';
import type { GithubApp } from './github/github-app.ts';
import { startGithubInstallationSweep } from './github/installation-sweep.ts';
import { startPullRequestRefresher } from './github/pull-request-refresh.ts';
import type { HausServerShutdown } from './haus-server-shutdown.ts';
import { type ManagedSkillSeeder, startManagedSkillSweep } from './managed-skills/seeder.ts';
import type { HausDatabase } from './postgres/connection.ts';
import { startMessagePush } from './push/message-push.ts';
import type { PushSender } from './push/push-sender.ts';
import type { ReminderClock } from './reminders/reminder-model.ts';
import { startReminderRetentionSweep } from './reminders/retention-sweep.ts';
import { startExecutionJournalRetentionSweep } from './server-agents/execution-journal-retention.ts';
import { startTriggerRetentionSweep } from './triggers/retention-sweep.ts';

const githubRecoveryDefaultIntervalMs = 10 * 60_000;
const pullRequestRefreshIntervalMs = 15_000;

interface ServerSweepsInput {
    agentDelivery: Pick<AgentDelivery, 'enqueue'>;
    appOrigin: string;
    artifactStorage: ArtifactStorage | null;
    attachmentRoot: AttachmentRoot;
    clock: ReminderClock;
    db: HausDatabase;
    githubApp: GithubApp | null;
    githubIngest(delivery: GithubDelivery): Promise<GithubIngestOutcome>;
    githubRecoveryIntervalMs?: number | null;
    pushReadGraceMs?: number;
    pushSender: PushSender | null;
    managedSkills: Pick<ManagedSkillSeeder, 'storage'>;
    timers?: SweepTimers;
    wakeAgents?(wakes: { agentId: string; serverId: string }[]): void;
}

export async function startServerSweeps(
    runtime: EffectRuntime<never>,
    scope: Scope.Scope,
    shutdown: Pick<HausServerShutdown, 'step'>,
    input: ServerSweepsInput
) {
    const { artifactStorage, pushSender } = input;
    const managedSkillStorage = input.managedSkills.storage;
    const sweeps: NamedSweep[] = [
        ...githubSweeps(runtime, input),
        ...(artifactStorage
            ? [
                  [
                      'artifact-retention',
                      () =>
                          startArtifactRetentionSweep(
                              input.db,
                              artifactStorage,
                              input.clock,
                              input.timers
                          ),
                  ] satisfies NamedSweep,
              ]
            : []),
        ...(managedSkillStorage
            ? [
                  [
                      'managed-skills',
                      () => startManagedSkillSweep(input.db, managedSkillStorage, input.timers),
                  ] satisfies NamedSweep,
              ]
            : []),
        [
            'reminder-retention',
            () => startReminderRetentionSweep(input.db, input.clock, input.timers),
        ],
        [
            'trigger-retention',
            () => startTriggerRetentionSweep(input.db, input.clock, input.timers),
        ],
        [
            'execution-journal-retention',
            () => startExecutionJournalRetentionSweep(input.db, input.clock, input.timers),
        ],
        [
            'invocation-retention',
            () =>
                startInvocationRetentionSweep(
                    input.db,
                    input.attachmentRoot,
                    input.clock,
                    input.timers
                ),
        ],
        [
            'unused-upload-retention',
            () =>
                startUnusedUploadRetentionSweep(
                    input.db,
                    input.attachmentRoot,
                    input.clock,
                    input.timers
                ),
        ],
        ['stale-claims', () => startStaleClaimSweep(input.db, input.clock, input.timers)],
        ...(pushSender
            ? [
                  [
                      'message-push',
                      () =>
                          startMessagePush(input.db, pushSender, {
                              appOrigin: input.appOrigin,
                              readGraceMs: input.pushReadGraceMs,
                          }),
                  ] satisfies NamedSweep,
              ]
            : []),
    ];
    for (const [name, start] of sweeps) {
        const started = start();
        await settle(
            runtime,
            Scope.extend(
                shutdown.step(`sweep:${name}`, () => started.close()),
                scope
            )
        );
    }
}

type NamedSweep = readonly [name: string, start: () => BootSweep];

function githubSweeps(runtime: EffectRuntime<never>, input: ServerSweepsInput) {
    const { githubApp } = input;
    if (!githubApp) {
        return [] satisfies NamedSweep[];
    }
    const recoveryIntervalMs =
        input.githubRecoveryIntervalMs === undefined
            ? githubRecoveryDefaultIntervalMs
            : input.githubRecoveryIntervalMs;
    const installations = () =>
        startGithubInstallationSweep(
            { app: githubApp, clock: input.clock, db: input.db, wake: input.wakeAgents },
            input.timers
        );
    const pullRequests = () =>
        startPullRequestRefresher(
            {
                app: githubApp,
                db: input.db,
                delivery: input.agentDelivery,
                wakeAgents: (wakes) => input.wakeAgents?.(wakes),
            },
            { intervalMs: pullRequestRefreshIntervalMs, timers: input.timers }
        );
    if (recoveryIntervalMs === null) {
        return [
            ['github-installations', installations],
            ['github-pull-requests', pullRequests],
        ] satisfies NamedSweep[];
    }
    const recovery = () =>
        startGithubDeliveryRecovery(
            {
                app: githubApp,
                clock: { now: () => new Date() },
                db: input.db,
                ingest: input.githubIngest,
                runtime,
            },
            { intervalMs: recoveryIntervalMs, timers: input.timers }
        );
    return [
        ['github-installations', installations],
        ['github-delivery-recovery', recovery],
        ['github-pull-requests', pullRequests],
    ] satisfies NamedSweep[];
}
