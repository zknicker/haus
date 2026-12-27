import { CellFact, CellPicker } from '../../components/ui/cell-row.tsx';
import { ProjectSearchList, ProjectValue, useProjectPicker } from './project-select.tsx';

export function ProjectCell({
    isDisabled,
    isReadOnly = false,
    onSelect,
    serverId,
    value,
}: {
    isDisabled?: boolean;
    isReadOnly?: boolean;
    onSelect: (projectId: string) => void;
    serverId: string;
    value: string | null;
}) {
    const picker = useProjectPicker({ onSelect, serverId, value });
    const shown = picker.selected ? <ProjectValue project={picker.selected} /> : null;

    if (isReadOnly) {
        return <CellFact label="Project">{shown}</CellFact>;
    }
    return (
        <>
            <CellPicker
                display={shown}
                isDisabled={isDisabled}
                label="Project"
                onChange={picker.onChange}
                placeholder="Select a project"
                value={value}
            >
                <ProjectSearchList projects={picker.projects} />
            </CellPicker>
            {picker.dialog}
        </>
    );
}
