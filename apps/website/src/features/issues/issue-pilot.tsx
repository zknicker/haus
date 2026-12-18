import type { IssueActor, IssuePilot } from '@haus/api';
import { Link } from '@heroui/react';
import { RelativeTime } from '../../components/time/relative-time.tsx';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { inboxDecisionRoute } from '../decisions/inbox-decision-link.ts';
import { useServerContext } from '../servers/server-context.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { useIssueActor } from './issue-actor.ts';

export type IssuePilotSnapshot = IssuePilot;
export type IssuePilotActor = IssueActor;

export type IssuePilotActivityEntry =
    | { actor: IssuePilotActor; createdAt: string; id: string; kind: 'seen' }
    | {
          actor: IssuePilotActor;
          createdAt: string;
          id: string;
          kind: 'task';
          task: NonNullable<IssuePilot['task']>;
      }
    | {
          actor: IssuePilotActor;
          createdAt: string;
          id: string;
          kind: 'waiting';
          waiting: NonNullable<IssuePilot['waiting']>;
      };

export function pilotActivityEntries(snapshot: IssuePilotSnapshot) {
    const entries: IssuePilotActivityEntry[] = [];
    if (snapshot.assignment.seenAt) {
        entries.push({
            actor: snapshot.assignment.assignedTo,
            createdAt: snapshot.assignment.seenAt,
            id: `seen:${actorKey(snapshot.assignment.assignedTo)}:${snapshot.assignment.seenAt}`,
            kind: 'seen',
        });
    }
    if (snapshot.task) {
        entries.push({
            actor: snapshot.assignment.assignedTo,
            createdAt: snapshot.task.startedAt,
            id: snapshot.task.id,
            kind: 'task',
            task: snapshot.task,
        });
    }
    if (snapshot.waiting) {
        entries.push({
            actor: snapshot.waiting.owner,
            createdAt: snapshot.waiting.updatedAt,
            id: snapshot.waiting.decisionId ?? `wait:${snapshot.waiting.updatedAt}`,
            kind: 'waiting',
            waiting: snapshot.waiting,
        });
    }
    return entries;
}

export function PilotActivityEntry({ entry }: { entry: IssuePilotActivityEntry }) {
    const { server } = useServerContext();
    const person = useIssueActor(server.id, entry.actor);
    const label = person?.label ?? 'Haus';
    return (
        <li
            className={`issue-activity__event issue-pilot-activity__row ${
                entry.kind === 'waiting' ? 'issue-pilot-activity__row--waiting' : ''
            }`}
        >
            <EntityAvatar name={label} size={24} src={person?.avatarUrl ?? null} />
            <span className="min-w-0 flex-1">
                <strong>{label}</strong> {entry.kind === 'seen' ? 'saw the assignment' : null}
                {entry.kind === 'task' ? (
                    <>
                        started{' '}
                        <Link href={taskRoute(server.slug, entry.task.shortId)}>
                            {entry.task.title}
                        </Link>
                    </>
                ) : null}
                {entry.kind === 'waiting' ? (
                    <>
                        is waiting for{' '}
                        {entry.waiting.decisionId ? (
                            <Link href={inboxDecisionRoute(server.slug, entry.waiting.decisionId)}>
                                {entry.waiting.reason}
                            </Link>
                        ) : (
                            entry.waiting.reason
                        )}
                        <span className="text-muted block text-xs">
                            Next check · {formatDate(entry.waiting.nextCheckAt)}
                        </span>
                    </>
                ) : null}
            </span>
            <span className="issue-activity__time">
                <RelativeTime value={entry.createdAt} />
            </span>
        </li>
    );
}

function actorKey(actor: IssueActor) {
    switch (actor.kind) {
        case 'captain':
            return actor.agentId;
        case 'task':
            return actor.taskId;
        case 'user':
            return actor.userId;
    }
}

function formatDate(value: string) {
    return new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' }).format(
        new Date(value)
    );
}
