import { ActivityStrip } from './strip.tsx';
import { useActiveAgentRows, useOpenActiveAgent } from './use-active-agent-rows.ts';
import { useHappeningNowRows, useOpenHappeningNowRow } from './use-happening-now-rows.ts';

export function CaptainActivityStrip({ className }: { className?: string }) {
    const entries = useActiveAgentRows();
    const happeningNow = useHappeningNowRows();
    const openAgent = useOpenActiveAgent();
    const openRow = useOpenHappeningNowRow();

    return (
        <ActivityStrip
            className={className}
            entries={entries}
            happeningNow={happeningNow}
            onOpenAgent={openAgent}
            onOpenRow={openRow}
        />
    );
}
