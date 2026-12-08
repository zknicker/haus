import { Button, Modal } from '@heroui/react';
import type * as React from 'react';
import { useDesktopPageOpeners } from '../../hooks/desktop-tabs/use-desktop-page-openers.ts';
import { TurnTraceProse } from './turn-trace-blocks.tsx';
import type { TurnTraceWorkspace } from './turn-trace-scope.tsx';
import type { TurnTraceImage } from './turn-trace-tool-model.ts';

export function TurnTraceImageViewer({
    children,
    image,
    path,
    src,
    workspace,
}: {
    children: React.ReactNode;
    image: TurnTraceImage;
    path: string;
    src: string;
    workspace: TurnTraceWorkspace;
}) {
    const name = image.file?.name ?? path;
    const openArtifact = useDesktopPageOpeners()?.openArtifact;
    const openInWorkspace = openArtifact
        ? () => openArtifact({ agentId: workspace.agentId, kind: 'workspaceFile', path }, name)
        : null;

    return (
        <Modal>
            <Modal.Trigger aria-label={`View ${name}`}>{children}</Modal.Trigger>
            <Modal.Backdrop isDismissable>
                <Modal.Container>
                    <Modal.Dialog className="modal__dialog--image">
                        {({ close }) => (
                            <TurnTraceImageViewerContent
                                image={image}
                                name={name}
                                onOpenInWorkspace={
                                    openInWorkspace
                                        ? () => {
                                              openInWorkspace();
                                              close();
                                          }
                                        : null
                                }
                                src={src}
                            />
                        )}
                    </Modal.Dialog>
                </Modal.Container>
            </Modal.Backdrop>
        </Modal>
    );
}

export function TurnTraceImageViewerContent({
    image,
    name,
    onOpenInWorkspace,
    src,
}: {
    image: TurnTraceImage;
    name: string;
    onOpenInWorkspace: (() => void) | null;
    src: string;
}) {
    return (
        <>
            <Modal.CloseTrigger />
            <Modal.Header>
                <Modal.Heading className="truncate">{name}</Modal.Heading>
            </Modal.Header>
            <Modal.Body className="grid justify-items-center gap-3">
                <img
                    alt={image.prompt ?? name}
                    className="h-auto max-h-[70vh] w-auto max-w-full rounded-md object-contain"
                    height={1024}
                    src={src}
                    width={1024}
                />
                {image.prompt ? (
                    <div className="w-full">
                        <TurnTraceProse text={image.prompt} />
                    </div>
                ) : null}
            </Modal.Body>
            {onOpenInWorkspace ? (
                <Modal.Footer>
                    <Button onPress={onOpenInWorkspace} variant="secondary">
                        Open in workspace
                    </Button>
                </Modal.Footer>
            ) : null}
        </>
    );
}
