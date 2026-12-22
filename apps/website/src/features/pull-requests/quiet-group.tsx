import { Button, Disclosure } from '@heroui/react';
import type * as React from 'react';

export function QuietGroup({ children, label }: { children: React.ReactNode; label: string }) {
    return (
        <Disclosure aria-label={label} className="task-rail-section">
            <Disclosure.Heading>
                <Button size="sm" slot="trigger" variant="ghost">
                    {label}
                    <Disclosure.Indicator />
                </Button>
            </Disclosure.Heading>
            <Disclosure.Content>
                <Disclosure.Body>{children}</Disclosure.Body>
            </Disclosure.Content>
        </Disclosure>
    );
}
