import { CellPicker } from '../../components/ui/cell-row.tsx';
import type { AgentModelOption } from './agent-model-options.ts';
import { disabledModelKeys, ModelSearchList } from './agent-model-picker.tsx';

export function AgentModelCell({
    onPick,
    options,
    selectedKey,
}: {
    onPick: (option: AgentModelOption) => void;
    options: readonly AgentModelOption[];
    selectedKey: string;
}) {
    const selected = options.find((option) => option.key === selectedKey);
    return (
        <CellPicker
            disabledKeys={disabledModelKeys(options)}
            display={selected ? <span className="truncate">{selected.label}</span> : null}
            isDisabled={options.length === 0}
            label="Model"
            onChange={(key) => {
                const picked = options.find((option) => option.key === key);
                if (picked && picked.key !== selectedKey) {
                    onPick(picked);
                }
            }}
            placeholder="Choose a model"
            value={selected ? selectedKey : null}
        >
            <ModelSearchList options={options} />
        </CellPicker>
    );
}
