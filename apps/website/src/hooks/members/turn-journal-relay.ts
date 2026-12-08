import type { AgentExecutionJournalResult } from '@haus/api';
import {
    getTurnJournalPresentation,
    type TurnJournalPresentation,
    unreadableTurnJournal,
} from '../../features/members/agent-profile/agent-activity-model.ts';

export interface TurnJournalSnapshot {
    isPending: boolean;
    presentation: TurnJournalPresentation | null;
    refreshError: string | null;
}

export const emptyTurnJournal: TurnJournalSnapshot = {
    isPending: true,
    presentation: null,
    refreshError: null,
};

export function createTurnJournalRelay(input: {
    isVisible?: () => boolean;
    read: () => Promise<AgentExecutionJournalResult>;
    runId: string;
    publish: (snapshot: TurnJournalSnapshot) => void;
}) {
    const isVisible = input.isVisible ?? (() => true);
    let disposed = false;
    let pending = false;
    let dirty = false;
    let changedWhileHidden = false;
    let snapshot = emptyTurnJournal;

    async function refresh() {
        if (disposed) {
            return;
        }
        if (pending) {
            dirty = true;
            return;
        }
        pending = true;
        do {
            dirty = false;
            let presentation: TurnJournalPresentation;
            try {
                presentation = getTurnJournalPresentation(await input.read(), input.runId);
            } catch {
                presentation = unreadableTurnJournal;
            }
            if (disposed) {
                return;
            }
            snapshot =
                presentation.kind !== 'available' && snapshot.presentation?.kind === 'available'
                    ? {
                          ...snapshot,
                          refreshError: `${presentation.description} Showing the last received activity.`,
                      }
                    : { isPending: false, presentation, refreshError: null };
            input.publish(snapshot);
        } while (dirty);
        pending = false;
    }

    return {
        refresh,
        changed() {
            if (isVisible()) {
                return refresh();
            }
            changedWhileHidden = true;
            return Promise.resolve();
        },
        shown() {
            if (!changedWhileHidden) {
                return Promise.resolve();
            }
            changedWhileHidden = false;
            return refresh();
        },
        dispose() {
            disposed = true;
        },
    };
}
