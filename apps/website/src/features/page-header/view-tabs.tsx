import { ToggleButton, ToggleButtonGroup } from '@heroui/react';

export function ViewTabs<Id extends string>({
    items,
    label,
    onChange,
    selected,
}: {
    items: readonly { id: Id; label: string }[];
    label: string;
    onChange: (id: Id) => void;
    selected: Id;
}) {
    return (
        <ToggleButtonGroup
            aria-label={label}
            className="view-tabs"
            disallowEmptySelection
            isDetached
            onSelectionChange={(keys) => {
                const [key] = [...keys];
                const next = items.find((item) => item.id === key);
                if (next) {
                    onChange(next.id);
                }
            }}
            selectedKeys={[selected]}
            selectionMode="single"
            size="sm"
        >
            {items.map((item) => (
                <ToggleButton id={item.id} key={item.id}>
                    {item.label}
                </ToggleButton>
            ))}
        </ToggleButtonGroup>
    );
}
