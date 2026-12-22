import type { PullRequestFile, PullRequestPage } from '@haus/api';
import { Button, Disclosure } from '@heroui/react';
import * as React from 'react';
import { type DiffHunk, parseDiffHunks } from '../../components/diff/diff-hunks.ts';
import { DiffHunks, DiffStatBadge } from '../../components/diff/diff-view.tsx';
import { IssueSection } from '../issues/issue-sections.tsx';
import { MissingPartNote } from './missing-part-note.tsx';

const statusLabels = {
    added: 'New',
    changed: null,
    removed: 'Deleted',
    renamed: 'Renamed',
} as const satisfies Record<PullRequestFile['status'], string | null>;

export function PullRequestFiles({
    files,
    filesTruncated,
    isMissing,
}: Pick<PullRequestPage, 'files' | 'filesTruncated'> & { isMissing: boolean }) {
    if (isMissing) {
        return (
            <IssueSection title="Files">
                <MissingPartNote />
            </IssueSection>
        );
    }
    if (files.length === 0) {
        return null;
    }
    return (
        <IssueSection count={String(files.length)} title="Files">
            <div className="flex flex-col gap-1">
                {files.map((file) => (
                    <ChangedFile file={file} key={file.path} />
                ))}
            </div>
            {filesTruncated ? (
                <p className="text-muted text-sm">
                    Only the first {files.length} files are listed here.
                </p>
            ) : null}
        </IssueSection>
    );
}

function ChangedFile({ file }: { file: PullRequestFile }) {
    const [expanded, setExpanded] = React.useState(false);
    const status = statusLabels[file.status];
    return (
        <Disclosure
            aria-label={file.path}
            className="task-rail-section"
            isExpanded={expanded}
            onExpandedChange={setExpanded}
        >
            <Disclosure.Heading>
                <Button className="max-w-full" size="sm" slot="trigger" variant="ghost">
                    <span className="min-w-0 truncate font-mono text-xs" title={file.path}>
                        {file.previousPath ? `${file.previousPath} → ${file.path}` : file.path}
                    </span>
                    {status ? <span className="text-xs">{status}</span> : null}
                    <DiffStatBadge additions={file.additions} deletions={file.deletions} />
                    <Disclosure.Indicator />
                </Button>
            </Disclosure.Heading>
            <Disclosure.Content>
                <Disclosure.Body>
                    {expanded ? <FilePatch patch={file.patch} /> : null}
                </Disclosure.Body>
            </Disclosure.Content>
        </Disclosure>
    );
}

function FilePatch({ patch }: { patch: string | null }) {
    const hunks = React.useMemo(() => readPatch(patch), [patch]);
    return hunks.length > 0 ? (
        <DiffHunks hunks={hunks} />
    ) : (
        <p className="text-muted px-3 py-1 text-sm">No preview for this file.</p>
    );
}

function readPatch(patch: string | null) {
    try {
        return parseDiffHunks(patch ?? '');
    } catch {
        return [] satisfies DiffHunk[];
    }
}
