import { ImageLightbox } from '../../components/chats/image-lightbox.tsx';
import { useAttachmentImage } from '../../hooks/servers/use-attachment-image.ts';
import { useImageGenerationDownload } from '../../hooks/servers/use-image-generation-download.ts';
import { ImageGenerationDetails, type ReadyImageGeneration } from './image-generation-details.tsx';
import { imageGenerationFilename } from './image-generation-presentation.ts';

export function ImageGenerationLightbox({
    generations,
    index,
    onClose,
    onIndexChange,
    serverId,
}: {
    generations: readonly ReadyImageGeneration[];
    index: number;
    onClose: () => void;
    onIndexChange: (index: number) => void;
    serverId: string;
}) {
    const generation = generations[index] ?? generations[0];
    const attachmentId = generation?.result.attachmentId;
    const loaded = useAttachmentImage(
        { attachmentId: attachmentId ?? '', kind: 'hosted', serverId },
        { enabled: attachmentId !== undefined }
    );
    const download = useImageGenerationDownload(serverId);

    if (!(generation && loaded.image)) {
        return null;
    }
    return (
        <ImageLightbox
            dataUrl={loaded.image.url}
            details={<ImageGenerationDetails generation={generation} />}
            download={{
                disabled: download.isPending,
                kind: 'action',
                onDownload: () => download.mutate(generation),
            }}
            filename={imageGenerationFilename(generation)}
            height={loaded.image.height}
            navigation={
                generations.length > 1
                    ? {
                          onNext:
                              index < generations.length - 1
                                  ? () => onIndexChange(index + 1)
                                  : undefined,
                          onPrevious: index > 0 ? () => onIndexChange(index - 1) : undefined,
                      }
                    : undefined
            }
            onOpenChange={(open) => {
                if (!open) {
                    onClose();
                }
            }}
            open
            title={generation.prompt}
            width={loaded.image.width}
        />
    );
}
