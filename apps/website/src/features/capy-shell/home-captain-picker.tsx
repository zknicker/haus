import type { Agent } from '@haus/api';
import { InlineSelect } from '@heroui-pro/react';
import { Label, ListBox } from '@heroui/react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';

export type HomeCaptain = Pick<
    Agent,
    'avatarUrl' | 'crewComputerId' | 'crewModel' | 'desiredModelId' | 'displayName' | 'id'
>;

const noCaptain = 'none';

export function HomeCaptainPicker({
    captain,
    captains,
    onChange,
}: {
    captain: HomeCaptain;
    captains: readonly HomeCaptain[];
    onChange: (captainId: string | null) => void;
}) {
    return (
        <InlineSelect
            aria-label="Captain"
            onChange={(next) => onChange(next === noCaptain ? null : String(next))}
            value={captain.id}
        >
            <InlineSelect.Trigger className="gap-1.5">
                <EntityAvatar name={captain.displayName} size={18} src={captain.avatarUrl} />
                <InlineSelect.Value>{() => captain.displayName}</InlineSelect.Value>
                <InlineSelect.Indicator />
            </InlineSelect.Trigger>
            <InlineSelect.Popover className="w-64" placement="bottom start">
                <ListBox>
                    {captains.map((entry) => (
                        <ListBox.Item id={entry.id} key={entry.id} textValue={entry.displayName}>
                            <EntityAvatar
                                name={entry.displayName}
                                size={18}
                                src={entry.avatarUrl}
                            />
                            <Label>{entry.displayName}</Label>
                            <ListBox.ItemIndicator />
                        </ListBox.Item>
                    ))}
                    <ListBox.Item id={noCaptain} textValue="No Captain">
                        <span aria-hidden="true" className="w-4.5 shrink-0" />
                        <Label>No Captain</Label>
                        <ListBox.ItemIndicator />
                    </ListBox.Item>
                </ListBox>
            </InlineSelect.Popover>
        </InlineSelect>
    );
}
