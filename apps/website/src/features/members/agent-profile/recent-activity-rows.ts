import type { AgentActivityTurn } from './agent-activity-turns.ts';

export interface RecentActivityRow {
    readonly count: number;
    readonly latest: AgentActivityTurn;
    readonly since: string;
}

export function collapseRecentActivity(
    turns: readonly AgentActivityTurn[],
    limit: number
): RecentActivityRow[] {
    const rows: RecentActivityRow[] = [];
    for (const turn of turns) {
        const previous = rows.at(-1);
        if (previous && isSameFailure(previous.latest, turn)) {
            rows[rows.length - 1] = {
                count: previous.count + 1,
                latest: previous.latest,
                since: turn.startedAt,
            };
            continue;
        }
        if (rows.length === limit) {
            break;
        }
        rows.push({ count: 1, latest: turn, since: turn.startedAt });
    }
    return rows;
}

function isSameFailure(left: AgentActivityTurn, right: AgentActivityTurn): boolean {
    return (
        left.kind === 'settled' &&
        right.kind === 'settled' &&
        left.status === 'failed' &&
        right.status === 'failed' &&
        left.failureKind === right.failureKind &&
        sameTrigger(left.trigger, right.trigger)
    );
}

function sameTrigger(left: AgentActivityTurn['trigger'], right: AgentActivityTurn['trigger']) {
    return JSON.stringify(left) === JSON.stringify(right);
}
