import { InlineSelect, type InlineSelectProps } from '@heroui-pro/react';
import { Description, Label, ListBox } from '@heroui/react';
import { ArrowRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Button, type ButtonProps } from 'react-aria-components';
import { Icon } from './icon.tsx';

export interface CellOption {
    description?: string;
    id: string;
    label: string;
    leading?: React.ReactNode;
}

export function CellRow({
    children,
    label,
    labelId,
}: {
    children: React.ReactNode;
    label: string;
    labelId?: string;
}) {
    return (
        <div className="cell-row">
            <span className="cell-row__label" id={labelId}>
                {label}
            </span>
            {children}
        </div>
    );
}

export function CellButton({
    label,
    value,
    ...props
}: Omit<ButtonProps, 'children' | 'className' | 'style' | 'value'> & {
    label: string;
    value: React.ReactNode;
}) {
    const id = React.useId();
    return (
        <CellRow label={label} labelId={`${id}-label`}>
            <Button
                aria-labelledby={props['aria-label'] ? undefined : `${id}-label ${id}-value`}
                {...props}
                className="cell-row__trigger"
            >
                <span className="cell-row__value" id={`${id}-value`}>
                    {value}
                </span>
                <Icon aria-hidden="true" className="cell-row__indicator" icon={ArrowRight01Icon} />
            </Button>
        </CellRow>
    );
}

export function CellFact({ children, label }: { children: React.ReactNode; label: string }) {
    return (
        <CellRow label={label}>
            <span className="cell-row__value" data-selectable-text="">
                {children}
            </span>
        </CellRow>
    );
}

export function CellPicker({
    children,
    display,
    label,
    ...props
}: Omit<InlineSelectProps, 'aria-label' | 'children' | 'className'> & {
    children: React.ReactNode;
    display?: React.ReactNode;
    label: string;
}) {
    return (
        <InlineSelect {...props} className="cell-row">
            <Label>{label}</Label>
            <InlineSelect.Trigger>
                <InlineSelect.Value>
                    {({ defaultChildren }) => display ?? defaultChildren}
                </InlineSelect.Value>
                <InlineSelect.Indicator />
            </InlineSelect.Trigger>
            <InlineSelect.Popover>{children}</InlineSelect.Popover>
        </InlineSelect>
    );
}

export function CellError({ children }: { children?: React.ReactNode }) {
    if (!children) {
        return null;
    }
    return (
        <p className="cell-row__error" data-selectable-text="" role="alert">
            {children}
        </p>
    );
}

export function CellValue({ option }: { option: CellOption | undefined }) {
    if (!option) {
        return null;
    }
    return (
        <span className="cell-row__value-content">
            {option.leading}
            <span className="truncate">{option.label}</span>
        </span>
    );
}

export function OptionCell({
    isDisabled,
    isReadOnly = false,
    label,
    onChange,
    options,
    placeholder,
    value,
}: {
    isDisabled?: boolean;
    isReadOnly?: boolean;
    label: string;
    onChange: (id: string) => void;
    options: readonly CellOption[];
    placeholder?: string;
    value: string | null;
}) {
    const selected = options.find((option) => option.id === value);
    if (isReadOnly) {
        return (
            <CellFact label={label}>
                <CellValue option={selected} />
            </CellFact>
        );
    }
    return (
        <CellPicker
            display={selected ? <CellValue option={selected} /> : null}
            isDisabled={isDisabled}
            label={label}
            onChange={(next) => {
                if (next !== null && String(next) !== value) {
                    onChange(String(next));
                }
            }}
            placeholder={placeholder}
            value={value}
        >
            <ListBox>
                {options.map((option) => (
                    <ListBox.Item id={option.id} key={option.id} textValue={option.label}>
                        {option.leading}
                        <div className="flex min-w-0 flex-col">
                            <Label>{option.label}</Label>
                            {option.description ? (
                                <Description>{option.description}</Description>
                            ) : null}
                        </div>
                        <ListBox.ItemIndicator />
                    </ListBox.Item>
                ))}
            </ListBox>
        </CellPicker>
    );
}
