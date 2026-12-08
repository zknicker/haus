import type { ArtifactPublicLink, ArtifactRecord } from '@haus/api';
import { Fragment, type ReactNode } from 'react';
import { Link } from 'react-router-dom';

export interface ArtifactRow {
    artifact: ArtifactRecord;
    facts: ArtifactRowFacts;
    publicLink: ArtifactPublicLink | null;
}

export interface ArtifactRowFacts {
    author: string;
    folder: { href: string; label: string; onOpen: () => void } | null;
    kind: string;
    time: string;
    title: string | null;
}

export function ArtifactRowMeta({ facts }: { facts: ArtifactRowFacts }) {
    const parts: { key: string; part: ReactNode }[] = [
        facts.title === null ? null : { key: 'title', part: facts.title },
        facts.folder ? { key: 'folder', part: <FolderLink folder={facts.folder} /> } : null,
        { key: 'author', part: facts.author },
        { key: 'kind', part: facts.kind },
        { key: 'time', part: facts.time },
    ].filter((entry) => entry !== null);
    return (
        <>
            {parts.map(({ key, part }, index) => (
                <Fragment key={key}>
                    {index > 0 ? ' · ' : null}
                    {part}
                </Fragment>
            ))}
        </>
    );
}

export function ArtifactRowAside({
    lead,
    narrow,
}: {
    lead: readonly { key: string; part: ReactNode }[];
    narrow: readonly { column: 'detail' | 'modified'; key: string; part: ReactNode }[];
}) {
    return (
        <span className="artifact-row-aside">
            {lead.map(({ key, part }) => (
                <span className="artifact-row-aside__part" key={key}>
                    {part}
                </span>
            ))}
            {narrow.map(({ column, key, part }) => (
                <span
                    className={`artifact-row-aside__part artifact-row-aside__part--${column}`}
                    key={key}
                >
                    {part}
                </span>
            ))}
        </span>
    );
}

export function FileRowAside({ facts }: { facts: ArtifactRowFacts }) {
    return (
        <ArtifactRowAside
            lead={[
                facts.title === null ? null : { key: 'title', part: facts.title },
                facts.folder ? { key: 'folder', part: <FolderLink folder={facts.folder} /> } : null,
            ].filter((entry) => entry !== null)}
            narrow={[
                { column: 'detail', key: 'author', part: facts.author },
                { column: 'modified', key: 'time', part: facts.time },
            ]}
        />
    );
}

function FolderLink({ folder }: { folder: NonNullable<ArtifactRowFacts['folder']> }) {
    const stop = (event: React.SyntheticEvent) => event.stopPropagation();
    return (
        <Link
            className="text-muted hover:text-foreground underline decoration-dotted underline-offset-2"
            onClick={(event) => {
                stop(event);
                folder.onOpen();
            }}
            onKeyDown={stop}
            onPointerDown={stop}
            onPointerUp={stop}
            title={`Show in ${folder.label}`}
            to={folder.href}
        >
            {folder.label}
        </Link>
    );
}
