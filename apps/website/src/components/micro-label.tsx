import type * as React from 'react';

export function MicroLabel({ children }: { children: React.ReactNode }) {
    return (
        <span className="text-muted text-xs font-medium tracking-wide uppercase">{children}</span>
    );
}
