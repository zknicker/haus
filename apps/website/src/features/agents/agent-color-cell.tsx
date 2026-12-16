import { type Agent, agentColorPresets, agentColorSchema } from '@haus/api';
import {
    Button,
    type Color,
    ColorArea,
    ColorField,
    ColorPicker,
    ColorSlider,
    ColorSwatch,
    ColorSwatchPicker,
    parseColor,
} from '@heroui/react';
import { useRef, useState } from 'react';
import { CellFact, CellRow } from '../../components/ui/cell-row.tsx';
import { useAgentColor } from '../../hooks/members/use-agent-color.ts';
import { useViewportBelow } from '../../hooks/use-viewport-below.ts';
import { resolveAgentColor } from './agent-color.ts';

export function useCaptainColorDraft(agent: Agent) {
    const update = useAgentColor(agent.serverId, agent.id);
    const [edit, setEdit] = useState<Color | null>();
    const choice =
        edit === undefined ? agent.color : edit && agentColorSchema.parse(edit.toString('hex'));
    const hex = resolveAgentColor({ ...agent, color: choice });
    return {
        changed: choice !== agent.color,
        color: edit ?? parseColor(hex),
        error: update.error?.message,
        hex,
        isAutomatic: choice === null,
        isPending: update.isPending,
        save: () => update.setColor(choice),
        setEdit,
    };
}

export function AgentColorCell({
    canEdit,
    draft,
}: {
    canEdit: boolean;
    draft: ReturnType<typeof useCaptainColorDraft>;
}) {
    const hexGroup = useRef<HTMLDivElement>(null);
    const compact = useViewportBelow(1024);
    if (!canEdit) {
        return (
            <CellFact label="Color">
                <ColorSwatch color={draft.hex} size="xs" />
                {draft.hex.toUpperCase()}
            </CellFact>
        );
    }
    return (
        <CellRow label="Color">
            <ColorPicker value={draft.color} onChange={draft.setEdit}>
                <ColorPicker.Trigger aria-label="Choose Captain color" isDisabled={draft.isPending}>
                    {draft.hex.toUpperCase()}
                    <ColorSwatch size="xs" />
                </ColorPicker.Trigger>
                <ColorPicker.Popover placement={compact ? 'bottom end' : 'right'}>
                    <ColorArea
                        aria-label="Saturation and brightness"
                        colorSpace="hsb"
                        xChannel="saturation"
                        yChannel="brightness"
                    >
                        <ColorArea.Thumb />
                    </ColorArea>
                    <ColorSlider aria-label="Hue" channel="hue" colorSpace="hsb">
                        <ColorSlider.Track>
                            <ColorSlider.Thumb />
                        </ColorSlider.Track>
                    </ColorSlider>
                    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-2">
                        <ColorField aria-label="Hex color" fullWidth>
                            <ColorField.Group ref={hexGroup} variant="secondary">
                                <ColorField.Input />
                            </ColorField.Group>
                        </ColorField>
                        <Button
                            aria-label="Reset to automatic color"
                            isDisabled={draft.isAutomatic}
                            size="sm"
                            variant="ghost"
                            type="button"
                            onPress={() => {
                                hexGroup.current?.querySelector('input')?.focus();
                                draft.setEdit(null);
                            }}
                        >
                            Reset
                        </Button>
                    </div>
                    <ColorSwatchPicker aria-label="Color presets" size="sm" variant="square">
                        {palette.map(({ color, label }) => (
                            <ColorSwatchPicker.Item aria-label={label} key={color} color={color}>
                                <ColorSwatchPicker.Swatch />
                            </ColorSwatchPicker.Item>
                        ))}
                    </ColorSwatchPicker>
                </ColorPicker.Popover>
            </ColorPicker>
        </CellRow>
    );
}

const swatches = [
    ...agentColorPresets,
    { label: 'Bright gold', color: '#ffcb38' },
    { label: 'Cyan', color: '#06b6d4' },
    { label: 'Black', color: '#000000' },
];
const order = [
    'Red',
    'Orange',
    'Gold',
    'Bright gold',
    'Green',
    'Teal',
    'Cyan',
    'Sky',
    'Blue',
    'Indigo',
    'Purple',
    'Pink',
    'Slate',
    'Black',
];
const palette = [...swatches].sort((a, b) => order.indexOf(a.label) - order.indexOf(b.label));
