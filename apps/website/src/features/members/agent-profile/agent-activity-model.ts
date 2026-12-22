import type {
    AgentActivityCategory,
    AgentActivityEvent,
    AgentActivityPhase,
    AgentExecutionJournalResult,
} from '@haus/api';

type ActivityCopy = Record<AgentActivityPhase, string>;

const activityCopy: Record<AgentActivityCategory, ActivityCopy> = {
    browsing: {
        completed: 'Browsed',
        failed: 'Failed while browsing',
        interrupted: 'Browsing was interrupted',
        started: 'Browsing…',
    },
    checking_messages: {
        completed: 'Checked messages',
        failed: 'Failed to check messages',
        interrupted: 'Message check was interrupted',
        started: 'Checking messages…',
    },
    compacting: {
        completed: 'Compacted context',
        failed: 'Failed to compact context',
        interrupted: 'Compaction was interrupted',
        started: 'Compacting context…',
    },
    delegating: {
        completed: 'Ran a sub-agent',
        failed: 'Sub-agent failed',
        interrupted: 'Sub-agent was interrupted',
        started: 'Running a sub-agent…',
    },
    editing_files: {
        completed: 'Edited files',
        failed: 'Failed to edit files',
        interrupted: 'File editing was interrupted',
        started: 'Editing files…',
    },
    reading_files: {
        completed: 'Read files',
        failed: 'Failed to read files',
        interrupted: 'File reading was interrupted',
        started: 'Reading files…',
    },
    received_message: {
        completed: 'Received a new message',
        failed: 'Failed to receive a new message',
        interrupted: 'Receiving a new message was interrupted',
        started: 'Received a new message…',
    },
    running_command: {
        completed: 'Ran a command',
        failed: 'Failed to run a command',
        interrupted: 'Command was interrupted',
        started: 'Running a command…',
    },
    searching_web: {
        completed: 'Searched the web',
        failed: 'Failed to search the web',
        interrupted: 'Web search was interrupted',
        started: 'Searching the web…',
    },
    sending_message: {
        completed: 'Sent a message',
        failed: 'Failed to send a message',
        interrupted: 'Message send was interrupted',
        started: 'Sending a message…',
    },
    starting_work: {
        completed: 'Started work',
        failed: 'Failed to start work',
        interrupted: 'Starting work was interrupted',
        started: 'Starting work…',
    },
    thinking: {
        completed: 'Thought',
        failed: 'Failed while thinking',
        interrupted: 'Thinking was interrupted',
        started: 'Thinking…',
    },
    updating_instructions: {
        completed: 'Updated instructions',
        failed: 'Failed to update instructions',
        interrupted: 'Instruction update was interrupted',
        started: 'Updating instructions…',
    },
    using_tool: {
        completed: 'Used a tool',
        failed: 'Failed while using a tool',
        interrupted: 'Tool use was interrupted',
        started: 'Using a tool…',
    },
    working: {
        completed: 'Worked',
        failed: 'Failed while working',
        interrupted: 'Work was interrupted',
        started: 'Working…',
    },
};

export type ActivityColor = 'accent' | 'danger' | 'success' | 'warning';

export function formatAgentActivityEvent(
    event: Pick<AgentActivityEvent, 'category' | 'phase' | 'toolRef'>
) {
    const copy = activityCopy[event.category][event.phase];
    if (event.category !== 'using_tool' || !event.toolRef) {
        return copy;
    }

    const toolCopy = {
        completed: `Used ${event.toolRef}`,
        failed: `Failed while using ${event.toolRef}`,
        interrupted: `${event.toolRef} was interrupted`,
        started: `Using ${event.toolRef}…`,
    } satisfies ActivityCopy;

    return toolCopy[event.phase];
}

export function formatAgentActivityDiagnosticInfo(events: readonly AgentActivityEvent[]) {
    return events
        .map((event) => `${event.occurredAt} · ${formatAgentActivityEvent(event)}`)
        .join('\n');
}

export function getAgentActivityColor(phase: AgentActivityPhase) {
    if (phase === 'failed') {
        return 'danger' satisfies ActivityColor;
    }
    if (phase === 'started') {
        return 'accent' satisfies ActivityColor;
    }
    if (phase === 'interrupted') {
        return 'warning' satisfies ActivityColor;
    }
    return 'success' satisfies ActivityColor;
}

export function getAgentActivityPhaseLabel(phase: AgentActivityPhase) {
    if (phase === 'failed') {
        return 'Failed';
    }
    if (phase === 'started') {
        return 'Active';
    }
    if (phase === 'interrupted') {
        return 'Interrupted';
    }
    return 'Completed';
}

export type TurnJournalPresentation =
    | {
          description: string;
          kind: 'missing';
          title: string;
      }
    | {
          description: string;
          kind: 'unavailable';
          title: string;
      }
    | {
          journal: Extract<AgentExecutionJournalResult, { status: 'available' }>['journal'];
          kind: 'available';
      };

export const unreadableTurnJournal: TurnJournalPresentation = {
    description: 'The Server did not return detailed activity.',
    kind: 'unavailable',
    title: 'Detailed activity unavailable',
};

export function getTurnJournalPresentation(
    result: AgentExecutionJournalResult | null,
    requestedRunId: string | null
) {
    if (!(requestedRunId && result) || result.runId !== requestedRunId) {
        return {
            description: 'This message has no available Server turn identity.',
            kind: 'missing',
            title: 'Turn details unavailable',
        } satisfies TurnJournalPresentation;
    }

    if (result.status === 'missing') {
        return {
            description:
                'The Server has no execution record for this turn yet. Its device syncs it when online.',
            kind: 'missing',
            title: 'Turn details unavailable',
        } satisfies TurnJournalPresentation;
    }

    return { journal: result.journal, kind: 'available' } satisfies TurnJournalPresentation;
}

export type TurnDetailAccess = 'journal' | 'summary';

export function getTurnDetailAccess(role: string) {
    return (role === 'member' ? 'summary' : 'journal') satisfies TurnDetailAccess;
}

export function shouldRequestExecutionJournal(input: {
    access: TurnDetailAccess;
    open: boolean;
    runId: string | null;
}) {
    return input.open && input.access === 'journal' && input.runId !== null;
}
