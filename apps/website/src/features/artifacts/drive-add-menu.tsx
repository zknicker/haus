import { Dropdown, Label, Separator } from '@heroui/react';
import {
    FileAddIcon,
    FileUploadIcon,
    FolderAddIcon,
    FolderUploadIcon,
    RestoreBinIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import { Icon } from '../../components/ui/icon.tsx';
import { HeaderAddButton } from '../page-header/header-add-button.tsx';

export interface DriveAdd {
    newFile: () => void;
    newFolder: () => void;
    uploading: boolean;
    uploadFiles: () => void;
    uploadFolder: () => void;
}

export interface DriveCreate {
    isPending: boolean;
    newFile: () => void;
    newFolder: () => void;
}

export function DriveAddMenu({
    add,
    onRecentlyDeleted,
}: {
    add: DriveAdd;
    onRecentlyDeleted?: () => void;
}) {
    return (
        <Dropdown>
            <HeaderAddButton label="Add" variant="secondary" />
            <Dropdown.Popover placement="bottom end">
                <Dropdown.Menu
                    aria-label="Add"
                    disabledKeys={add.uploading ? ['uploadFiles', 'uploadFolder'] : []}
                >
                    <Dropdown.Item id="newFile" onAction={add.newFile} textValue="New file">
                        <Icon aria-hidden="true" icon={FileAddIcon} size={16} />
                        <Label>New file</Label>
                    </Dropdown.Item>
                    <Dropdown.Item id="newFolder" onAction={add.newFolder} textValue="New folder">
                        <Icon aria-hidden="true" icon={FolderAddIcon} size={16} />
                        <Label>New folder…</Label>
                    </Dropdown.Item>
                    <Separator />
                    <Dropdown.Item
                        id="uploadFiles"
                        onAction={add.uploadFiles}
                        textValue="Upload files"
                    >
                        <Icon aria-hidden="true" icon={FileUploadIcon} size={16} />
                        <Label>Upload files…</Label>
                    </Dropdown.Item>
                    <Dropdown.Item
                        id="uploadFolder"
                        onAction={add.uploadFolder}
                        textValue="Upload folder"
                    >
                        <Icon aria-hidden="true" icon={FolderUploadIcon} size={16} />
                        <Label>Upload folder…</Label>
                    </Dropdown.Item>
                    {onRecentlyDeleted ? (
                        <>
                            <Separator />
                            <Dropdown.Item
                                id="deleted"
                                textValue="Recently deleted"
                                onAction={onRecentlyDeleted}
                            >
                                <Icon aria-hidden="true" icon={RestoreBinIcon} size={16} />
                                <Label>Recently deleted</Label>
                            </Dropdown.Item>
                        </>
                    ) : null}
                </Dropdown.Menu>
            </Dropdown.Popover>
        </Dropdown>
    );
}
