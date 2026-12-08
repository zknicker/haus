import { ItemCardGroup, Segment } from '@heroui-pro/react';
import type { ReactNode } from 'react';
import { TokenConfigurationGrid } from './token-configuration-grid.tsx';
import { TokenTotalKpis } from './token-total-kpis.tsx';
import { TokenUsageChart } from './token-usage-chart.tsx';
import type { TokenUsageRange, TokenUsageView } from './token-usage-view.ts';

const ranges: TokenUsageRange[] = [7, 30, 90];

/**
 * The dashboard body, general to specific: a titled section of range totals
 * and the daily trend, then the per-configuration breakdown as its own titled
 * section. Totals and chart share the tight grid-card gap so they read as one
 * cluster rather than equally spaced islands. A fragment, so the hosting
 * column's own rhythm separates cluster from breakdown.
 *
 * The filters sit on the cluster's section header, like every settings
 * page's search and filters, not in the shell band: the band's 3rem chrome
 * fits compact actions only.
 */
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
