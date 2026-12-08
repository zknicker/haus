import type { AdventCountedFact, AdventFactStats } from '../fact-stats.ts';
import type { Line } from './line.ts';

export interface FactCopy<F extends AdventCountedFact> {
    empty: readonly Line[];
    lines(stat: AdventFactStats[F]): readonly Line[];
    title: string;
}

export type FactCopyBook<F extends AdventCountedFact = AdventCountedFact> = {
    [K in F]: FactCopy<K>;
};
