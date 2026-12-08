import { Button, FieldError, Input, Label, TextArea, TextField, Tooltip } from '@heroui/react';
import { InformationCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';

export function ProfileTextField({
    autoFocus,
    info,
    isDisabled,
    label,
    limit,
    multiline,
    onChange,
    onSubmit,
    placeholder,
    value,
}: {
    autoFocus?: boolean;
    info?: React.ReactNode;
    isDisabled?: boolean;
    label: string;
    limit: { kind: 'counted'; max: number } | { kind: 'hard'; max: number };
    multiline?: { rows: number };
    onChange: (value: string) => void;
    onSubmit?: () => void;
    placeholder: string;
    value: string;
}) {
    const length = value.trim().length;
    const isOver = limit.kind === 'counted' && length > limit.max;

    return (
        <TextField
            fullWidth
            isDisabled={isDisabled}
            isInvalid={isOver}
            onChange={onChange}
            value={value}
            variant="secondary"
        >
            <div className="flex min-h-7 items-center justify-between gap-2">
                <div className="flex items-center gap-0.5">
                    <Label>{label}</Label>
                    {info ? <ProfileFieldInfo label={label}>{info}</ProfileFieldInfo> : null}
                </div>
                {limit.kind === 'counted' ? (
                    <span
                        aria-hidden="true"
                        className={`text-xs tabular-nums ${isOver ? 'text-danger' : 'text-muted'}`}
                    >
                        {length}/{limit.max}
                    </span>
                ) : null}
            </div>
            {multiline ? (
                <TextArea autoFocus={autoFocus} placeholder={placeholder} rows={multiline.rows} />
            ) : (
                <Input
                    autoFocus={autoFocus}
                    maxLength={limit.kind === 'hard' ? limit.max : undefined}
                    onKeyDown={(event) => {
                        if (event.key === 'Enter' && onSubmit) {
                            event.preventDefault();
                            onSubmit();
                        }
                    }}
                    placeholder={placeholder}
                />
            )}
            {isOver ? <FieldError>{`Keep it to ${limit.max} characters.`}</FieldError> : null}
        </TextField>
    );
}

export function ProfileFieldInfo({
    children,
    label,
}: {
    children: React.ReactNode;
    label: string;
}) {
    return (
        <Tooltip delay={0}>
            <Button
                aria-label={`About ${label}`}
                isIconOnly
                size="sm"
                type="button"
                variant="ghost"
            >
                <Icon icon={InformationCircleIcon} size={14} />
            </Button>
            <Tooltip.Content placement="top">{children}</Tooltip.Content>
        </Tooltip>
    );
}
