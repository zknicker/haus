import * as React from 'react';
import type { UploadSource } from './upload-plan.ts';
import { inputUploadSources } from './upload-sources.ts';

export function useUploadPickers(onSources: (sources: UploadSource<File>[]) => void) {
    const filesRef = React.useRef<HTMLInputElement>(null);
    const folderRef = React.useRef<HTMLInputElement>(null);
    const onChange = (event: React.ChangeEvent<HTMLInputElement>) => {
        const input = event.currentTarget;
        const sources = inputUploadSources(input.files ?? []);
        input.value = '';
        onSources(sources);
    };

    const inputs = (
        <>
            <input
                aria-label="Upload files"
                hidden
                multiple
                onChange={onChange}
                ref={filesRef}
                type="file"
            />
            <input
                aria-label="Upload a folder"
                hidden
                onChange={onChange}
                ref={(element) => {
                    folderRef.current = element;
                    element?.setAttribute('webkitdirectory', '');
                }}
                type="file"
            />
        </>
    );

    return {
        inputs,
        openFiles: () => filesRef.current?.click(),
        openFolder: () => folderRef.current?.click(),
    };
}
