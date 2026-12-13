import { ItemCardGroup, Segment } from '@heroui-pro/react';
import type { ReactNode } from 'react';
import { TokenConfigurationGrid } from './token-configuration-grid.tsx';
import { TokenTotalKpis } from './token-total-kpis.tsx';
import { TokenUsageChart } from './token-usage-chart.tsx';
import type { TokenUsageRange, TokenUsageView } from './token-usage-view.ts';

const ranges: TokenUsageRange[] = [7, 30, 90];

export function TokenUsageDashboard({
    controls,
    view,
}: {
    controls?: ReactNode;
    view: TokenUsageView;
}) {
    return (
        <>
            <ItemCardGroup variant="transparent">
                <ItemCardGroup.Header>
                    <ItemCardGroup.Title>Token usage</ItemCardGroup.Title>
                    {controls}
                </ItemCardGroup.Header>
                <TokenUsageCluster view={view} />
            </ItemCardGroup>
            <TokenConfigurationGrid rows={view.configurations} />
        </>
    );
}

function TokenUsageCluster({ view }: { view: TokenUsageView }) {
    return (
        <div className="grid gap-3">
            <TokenTotalKpis totals={view.totals} />
            <TokenUsageChart view={view} />
        </div>
    );
}

export function TokenUsageRangePicker({
    days,
    onChange,
}: {
    days: TokenUsageRange;
    onChange: (days: TokenUsageRange) => void;
}) {
    return (
        <Segment
            aria-label="Token usage range"
            onSelectionChange={(key) => {
                const selected = ranges.find((range) => String(range) === String(key));
                if (selected) {
                    onChange(selected);
                }
            }}
            selectedKey={String(days)}
            size="sm"
        >
            {ranges.map((range) => (
                <Segment.Item aria-label={`${range} days`} id={String(range)} key={range}>
                    {range}d
                </Segment.Item>
            ))}
        </Segment>
    );
}
