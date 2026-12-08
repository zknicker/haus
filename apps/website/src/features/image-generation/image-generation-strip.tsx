import type { ImageGeneration } from '@haus/api';
import * as React from 'react';
import { MessageMediaStrip } from '../chats/message-media-strip.tsx';
import { ImageGenerationCard } from './image-generation-card.tsx';
import { isReadyImageGeneration } from './image-generation-details.tsx';
import { ImageGenerationLightbox } from './image-generation-lightbox.tsx';

export function ImageGenerationStrip({
    firstIndex = 0,
    generations,
    serverId,
}: {
    firstIndex?: number;
    generations: readonly ImageGeneration[];
    serverId: string;
}) {
    const [viewingId, setViewingId] = React.useState<string | null>(null);
    const ready = generations.filter(isReadyImageGeneration);
    const viewing = ready.findIndex((generation) => generation.id === viewingId);

    return (
        <div className="min-w-0 first:mt-1.5">
            <MessageMediaStrip>
                {generations.map((generation, index) => (
                    <ImageGenerationCard
                        generation={generation}
                        index={firstIndex + index}
                        key={generation.id}
                        onOpen={() => setViewingId(generation.id)}
                        serverId={serverId}
                    />
                ))}
            </MessageMediaStrip>
            {viewing >= 0 ? (
                <ImageGenerationLightbox
                    generations={ready}
                    index={viewing}
                    onClose={() => setViewingId(null)}
                    onIndexChange={(index) => setViewingId(ready[index]?.id ?? null)}
                    serverId={serverId}
                />
            ) : null}
        </div>
    );
}
