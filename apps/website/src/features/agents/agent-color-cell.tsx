import { type Agent, agentColorPresets, agentColorSchema } from '@haus/api';
import { ColorSwatch } from '@heroui/react';
import { type CellOption, OptionCell } from '../../components/ui/cell-row.tsx';
import { useAgentColor } from '../../hooks/members/use-agent-color.ts';
import { resolveAgentColor } from './agent-color.ts';

export function AgentColorCell({ agent, canEdit }: { agent: Agent; canEdit: boolean }) {
    const update = useAgentColor(agent.serverId, agent.id);
    const current = resolveAgentColor(agent).toLowerCase();
    const options = colorOptions.some((option) => option.id === current)
        ? colorOptions
        : [...colorOptions, colorOption(current, 'Custom')];

    return (
        <OptionCell
            isReadOnly={!canEdit}
            label="Color"
            onChange={(next) => {
                const picked = agentColorSchema.safeParse(next);
                if (picked.success) {
                    update.setColor(picked.data);
                }
            }}
            options={options}
            value={current}
        />
    );
}

const colorOptions = agentColorPresets.map((preset) => colorOption(preset.color, preset.label));

function colorOption(color: string, label: string) {
    return {
        id: color.toLowerCase(),
        label,
        leading: <ColorSwatch color={color} shape="circle" size="xs" />,
    } satisfies CellOption;
}
