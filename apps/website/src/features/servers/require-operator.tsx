import type { ServerRole } from '@haus/api/membership';
import { EmptyState } from '@heroui-pro/react';
import type React from 'react';

export function RequireOperator({
    children,
    description,
    role,
}: {
    children: React.ReactNode;
    description?: string;
    role: ServerRole;
}): React.ReactElement {
    if (role === 'owner' || role === 'admin') {
        return <>{children}</>;
    }

    return (
        <div className="flex h-full items-center justify-center">
            <EmptyState>
                <EmptyState.Header>
                    <EmptyState.Title>Owner or Admin required</EmptyState.Title>
                    {description ? (
                        <EmptyState.Description>{description}</EmptyState.Description>
                    ) : null}
                </EmptyState.Header>
            </EmptyState>
        </div>
    );
}
