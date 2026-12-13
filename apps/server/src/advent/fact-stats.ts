import type { AdventFact } from '@haus/api';

export type AdventCountedFact = Exclude<AdventFact, 'recap'>;

interface Count {
    count: number;
}

interface NamedCount {
    count: number;
    name: string;
}

export interface AdventFactStats {
    'agents-at-table': Count;
    'busiest-day': {
        count: number;
        date: string;
    };
    'busiest-hour': {
        count: number;
        hour: number;
    };
    'closest-dm': NamedCount;
    'conversations-started': Count;
    'early-bird': {
        minuteOfDay: number;
        mornings: number;
    };
    'favorite-reaction': { count: number; emoji: string };
    'files-shared': Count;
    'full-house': NamedCount;
    'hardest-worker': { name: string; turns: number };
    'in-demand': Count;
    'longest-conversation': {
        replies: number;
        room: string | null;
    };
    'longest-streak': {
        days: number;
        endedOn: string;
    };
    'loudest-channel': NamedCount;
    'messages-sent': Count;
    'most-thanked-agent': NamedCount;
    'new-channels': { count: number; latest: string };
    'night-owl': Count;
    'quickest-reply': { name: string; seconds: number };
    'quiet-month': {
        count: number;
        month: number;
    };
    'tasks-closed': Count;
    'tokens-used': { tokens: number };
    'weekends-off': { percent: number; total: number; weekend: number };
}

export type AdventFactStat<F extends AdventCountedFact> = AdventFactStats[F] | null;

export interface AdventRecapCounts {
    chats: number;
    conversations: number;
}
