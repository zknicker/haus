import { CompactCodeBlock } from '../../../components/code/compact-code-block.tsx';

export function SettingsDialogSubject({ name, path }: { name: string; path?: string }) {
    return (
        <div className="mb-2 flex min-w-0 flex-col gap-2" data-selectable-text="">
            <span className="text-foreground font-medium break-all">{name}</span>
            {path ? <CompactCodeBlock code={path} copyLabel="Copy path" label="Path" /> : null}
        </div>
    );
}
