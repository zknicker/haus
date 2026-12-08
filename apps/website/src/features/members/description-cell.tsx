import { AGENT_DESCRIPTION_MAX_LENGTH } from '@haus/api';
import { Popover } from '@heroui/react';
import type * as React from 'react';
import { CellButton, CellFact } from '../../components/ui/cell-row.tsx';
import { ProfileTextField } from './profile-text-field.tsx';

export function DescriptionCell(props: {
    isReadOnly?: boolean;
    onChange: (value: string) => void;
    placeholder: string;
    value: string;
}) {
    return <ProseCell {...props} label="Description" max={AGENT_DESCRIPTION_MAX_LENGTH} />;
}

export function ProseCell({
    info,
    isReadOnly = false,
    label,
    max,
    onChange,
    placeholder,
    value,
}: {
    info?: React.ReactNode;
    isReadOnly?: boolean;
    label: string;
    max: number;
    onChange: (value: string) => void;
    placeholder: string;
    value: string;
}) {
    const shown = <span className="truncate">{value.trim() || placeholder}</span>;
    if (isReadOnly) {
        return <CellFact label={label}>{shown}</CellFact>;
    }
    return (
        <Popover>
            <CellButton label={label} value={shown} />
            <Popover.Content className="w-80" placement="bottom end">
                <Popover.Dialog aria-label={label}>
                    <ProfileTextField
                        autoFocus
                        info={info}
                        label={label}
                        limit={{ kind: 'counted', max }}
                        multiline={{ rows: 4 }}
                        onChange={onChange}
                        placeholder={placeholder}
                        value={value}
                    />
                </Popover.Dialog>
            </Popover.Content>
        </Popover>
    );
}
