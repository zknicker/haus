import type { AdventLineRun } from '@haus/api';

export function AdventLine({ runs }: { runs: readonly AdventLineRun[] }) {
    return runs.map((run, index) =>
        run.strong ? (
            <strong className="text-foreground font-semibold" key={index}>
                {run.text}
            </strong>
        ) : (
            <span key={index}>{run.text}</span>
        )
    );
}

export const adventFallbackLine = "The ledger's stuck in the snow. Try again in a bit.";
