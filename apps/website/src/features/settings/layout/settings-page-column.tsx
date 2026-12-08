import type * as React from 'react';
import { cn } from '../../../lib/utils.ts';
import { PageColumn } from '../../shell/page-column.tsx';

export function SettingsPageColumn({ className, ...props }: React.ComponentProps<'div'>) {
    return <PageColumn className={cn('box-content w-auto max-w-212', className)} {...props} />;
}
