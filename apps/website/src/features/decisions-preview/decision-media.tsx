import type { DecisionMedia as DecisionMediaRecord } from './decisions.fixture.ts';
import { HoodieThumb } from './hoodie-thumb.tsx';

export function DecisionMedia({ media }: { media: DecisionMediaRecord }) {
    if (media.kind === 'images') {
        return (
            <div className="grid grid-cols-[repeat(2,minmax(0,11rem))] gap-2">
                {media.images.map((image) => (
                    <figure className="flex flex-col gap-1.5" key={image.id}>
                        <HoodieThumb phrase={image.phrase} />
                        <figcaption className="text-muted text-sm">{image.label}</figcaption>
                    </figure>
                ))}
            </div>
        );
    }
    return (
        <figure className="flex flex-col gap-2">
            <figcaption className="text-muted text-sm">{media.title}</figcaption>
            <img
                alt={media.alt}
                className="border-separator w-full max-w-md rounded-xl border"
                height={300}
                src={media.src}
                width={940}
            />
        </figure>
    );
}
