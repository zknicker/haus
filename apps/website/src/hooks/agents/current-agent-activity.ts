import type {
    Agent,
    AgentActivityEvent,
    AgentCurrentActivity,
    AgentLifecycleEvent,
} from '@haus/api';
import {
    AGENT_ACTIVE_DELEGATIONS_MAX,
    isAgentCurrentActivityTerminalEvent,
    isAgentFinishingActivityEvent,
    projectAgentCurrentActivity,
} from '@haus/api/agent-activity';

export type CurrentAgentActivity = AgentCurrentActivity;

const activityLabels: Record<AgentActivityEvent['category'], string> = {
    browsing: 'Browsing…',
    checking_messages: 'Checking messages…',
    compacting: 'Compacting context…',
    delegating: 'Running a sub-agent…',
    editing_files: 'Editing files…',
    reading_files: 'Reading files…',
    received_message: 'Received a new message…',
    running_command: 'Running a command…',
    searching_web: 'Searching the web…',
    sending_message: 'Sending a message…',
    starting_work: 'Starting work…',
    thinking: 'Thinking…',
    updating_instructions: 'Updating instructions…',
    using_tool: 'Using a tool…',
    working: 'Working…',
};

export function formatCurrentAgentActivityLabel(activity: AgentActivityEvent) {
    if (isAgentFinishingActivityEvent(activity)) {
        return 'Finishing up…';
    }
    if (activity.category === 'using_tool' && activity.toolRef) {
        return `Using ${activity.toolRef}…`;
    }
    return activityLabels[activity.category];
}

export function applyCurrentAgentActivityEvent(
    activities: readonly CurrentAgentActivity[],
    event: AgentActivityEvent
) {
    const index = activities.findIndex((activity) => activityKey(activity) === activityKey(event));
    const current = index >= 0 ? activities[index] : undefined;

    if (current && event.position <= current.position) {
        return [...activities];
    }
    if (current && isAgentCurrentActivityTerminalEvent(event)) {
        return [...activities];
    }

    const projected = projectAgentCurrentActivity(current ?? null, event);
    if (!projected) {
        return index < 0
            ? [...activities]
            : activities.filter((_, itemIndex) => itemIndex !== index);
    }

    if (index < 0) {
        return [
            ...activities.filter((activity) => activity.agentId !== projected.agentId),
            projected,
        ];
    }

    return activities.map((activity, itemIndex) => (itemIndex === index ? projected : activity));
}

export function projectCurrentAgentActivitySnapshot(activities: readonly CurrentAgentActivity[]) {
    return activities.filter(
        (activity) => activity.phase === 'started' || isAgentFinishingActivityEvent(activity)
    );
}

export function reconcileCurrentAgentActivity(
    snapshot: readonly CurrentAgentActivity[],
    overlays: readonly CurrentAgentActivityLiveOverlay[]
) {
    const projected = projectCurrentAgentActivitySnapshot(snapshot);
    return overlays.reduce(
        (activities, overlay) =>
            applyCurrentAgentActivityEvent(
                activities,
                withSnapshotDelegations(activities, overlay)
            ),
        projected
    );
}

export interface CurrentAgentActivityLiveOverlay {
    event: CurrentAgentActivity;
    latestPosition: number;
    settledOperationIds: readonly string[];
}

export function mergeCurrentAgentActivityLiveEvent(
    previous: CurrentAgentActivityLiveOverlay | undefined,
    event: AgentActivityEvent
) {
    const sameRun = previous?.event.runId === event.runId;
    if (previous && sameRun && previous.latestPosition >= event.position) {
        return previous;
    }
    const overlay: CurrentAgentActivityLiveOverlay = {
        event:
            previous && sameRun ? mergeSameRunEvent(previous.event, event) : freshActivity(event),
        latestPosition: event.position,
        settledOperationIds: settledDelegations(
            sameRun ? (previous?.settledOperationIds ?? []) : [],
            event
        ),
    };
    return overlay;
}

function mergeSameRunEvent(previous: CurrentAgentActivity, event: AgentActivityEvent) {
    if (isAgentCurrentActivityTerminalEvent(event)) {
        return previous;
    }
    const finishing = isAgentFinishingActivityEvent(previous);
    if (finishing && event.phase !== 'started') {
        return previous;
    }
    if (previous.phase === 'started' || finishing) {
        return (
            projectAgentCurrentActivity(previous, event) ?? {
                ...event,
                runStartedAt: previous.runStartedAt,
            }
        );
    }
    return freshActivity(event);
}

function freshActivity(event: AgentActivityEvent) {
    return projectAgentCurrentActivity(null, event) ?? { ...event, runStartedAt: null };
}

export function filterCurrentAgentActivityByAvailability(
    activities: readonly CurrentAgentActivity[],
    agents: readonly Pick<Agent, 'availability' | 'id'>[]
) {
    const workingAgentIds = new Set(
        agents.flatMap((agent) => (agent.availability === 'working' ? [agent.id] : []))
    );
    return activities.filter((activity) => workingAgentIds.has(activity.agentId));
}

export function filterCurrentAgentActivityByLifecycle(
    activities: readonly CurrentAgentActivity[],
    lifecycles: ReadonlyMap<string, AgentLifecycleEvent>
) {
    return activities.filter((activity) => {
        const lifecycle = lifecycles.get(activity.agentId);
        return !lifecycle || lifecycle.phase === 'settled' || lifecycle.runId === activity.runId;
    });
}

function withSnapshotDelegations(
    activities: readonly CurrentAgentActivity[],
    overlay: CurrentAgentActivityLiveOverlay
) {
    const { event } = overlay;
    const snapshot = activities.find((activity) => activityKey(activity) === activityKey(event));
    const inherited = (snapshot?.activeDelegations ?? []).filter(
        (delegation) =>
            !(
                overlay.settledOperationIds.includes(delegation.operationId) ||
                event.activeDelegations?.some((own) => own.operationId === delegation.operationId)
            )
    );
    if (inherited.length === 0) {
        return event;
    }
    const activeDelegations = [...inherited, ...(event.activeDelegations ?? [])].slice(
        0,
        AGENT_ACTIVE_DELEGATIONS_MAX
    );
    const category =
        event.category === 'working' && event.phase === 'started' ? 'delegating' : event.category;
    return { ...event, activeDelegations, category };
}

function settledDelegations(settled: readonly string[], event: AgentActivityEvent) {
    if (event.category !== 'delegating' || event.phase === 'started' || !event.operationId) {
        return settled;
    }
    return settled.includes(event.operationId) ? settled : [...settled, event.operationId];
}

function activityKey(activity: AgentActivityEvent) {
    return `${activity.agentId}:${activity.runId}`;
}
