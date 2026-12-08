import { Input, TextField } from '@heroui/react';

export function HeadingField({
    autoFocus,
    isReadOnly = false,
    label,
    maxLength,
    onChange,
    placeholder,
    value,
}: {
    autoFocus?: boolean;
    isReadOnly?: boolean;
    label: string;
    maxLength: number;
    onChange: (value: string) => void;
    placeholder: string;
    value: string;
}) {
    if (isReadOnly) {
        return (
            <p className="heading-field heading-field__text" data-selectable-text="">
                {value}
            </p>
        );
    }
    return (
        <TextField
            aria-label={label}
            className="heading-field"
            maxLength={maxLength}
            onChange={onChange}
            value={value}
        >
            <Input autoFocus={autoFocus} placeholder={placeholder} />
        </TextField>
    );
}
