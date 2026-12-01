import { BarChart } from '@heroui-pro/react/bar-chart';
import type { DecisionMedia as DecisionMediaRecord } from './decisions.fixture.ts';
import { HoodieThumb } from './hoodie-thumb.tsx';

export function DecisionMedia({ media }: { media: DecisionMediaRecord }) {
    if (media.kind === 'images') {
        return (
            <div className="grid grid-cols-[repeat(2,minmax(0,11rem))] gap-2">
                {media.images.map((image) => (
                    <figure className="flex flex-col gap-1.5" key={image.id}>
                        <HoodieThumb phrase={image.phrase} />
                        <figcaption className="text-muted text-sm">{image.label}</figcaption>
                    </figure>
                ))}
            </div>
        );
    }
    return (
        <figure className="flex flex-col gap-2">
            <figcaption className="text-muted text-sm">{media.title}</figcaption>
            <BarChart
                data={[...media.bars]}
                height={media.bars.length * 28}
                layout="vertical"
                margin={{ bottom: 0, left: 0, right: 40, top: 0 }}
            >
                <BarChart.XAxis hide type="number" />
                <BarChart.YAxis dataKey="label" tickMargin={8} type="category" width={128} />
                <BarChart.Bar
                    barSize={10}
                    dataKey="value"
                    fill="var(--color-accent)"
                    isAnimationActive={false}
                    label={{
                        fill: 'var(--color-muted)',
                        fontSize: 12,
                        formatter: (value: unknown) => Number(value).toFixed(1),
                        position: 'right',
                    }}
                    radius={[0, 4, 4, 0]}
                />
            </BarChart>
        </figure>
    );
}
