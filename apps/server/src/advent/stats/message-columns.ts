import type { SQL } from 'drizzle-orm';
import type { AdventCountedFact } from '../fact-stats.ts';
import type { AdventScope } from '../year-scope.ts';

export type MessageColumns<F extends AdventCountedFact> = {
    [K in F]: (scope: AdventScope) => SQL;
};
