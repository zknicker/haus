import { EmptyState } from '@heroui-pro/react';
import { Card } from '@heroui/react';
import { ChartHistogramIcon } from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';

export function UsageEmptyCard({ description, title }: { description: string; title: string }) {
    return (
        <Card>
            <Card.Content className="flex justify-center py-12">
                <EmptyState>
                    <EmptyState.Header>
                        <EmptyState.Media variant="icon">
                            <Icon className="size-5" icon={ChartHistogramIcon} />
                        </EmptyState.Media>
                        <EmptyState.Title>{title}</EmptyState.Title>
                        <EmptyState.Description className="max-w-sm text-pretty">
                            {description}
                        </EmptyState.Description>
                    </EmptyState.Header>
                </EmptyState>
            </Card.Content>
        </Card>
    );
}
