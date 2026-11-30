export function SettingsDialogSubject({ name, path }: { name: string; path?: string }) {
    return (
        <div className="mb-2 flex min-w-0 flex-col" data-selectable-text="">
            <span className="text-foreground font-medium break-all">{name}</span>
            {path ? <span className="text-muted font-mono text-xs break-all">{path}</span> : null}
        </div>
    );
}
