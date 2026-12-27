import { Globe02Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from './icon.tsx';

const markSize = 16;
export function Favicon({ url }: { url: string | null }) {
    const [contrast, setContrast] = React.useState<{ url: string; style: string }>();
    const [failedUrl, setFailedUrl] = React.useState<string | null>(null);
    if (!url || url === failedUrl) {
        return (
            <Icon
                aria-hidden="true"
                icon={Globe02Icon}
                size={markSize}
                className="text-muted shrink-0"
            />
        );
    }
    return (
        <img
            alt=""
            className={`shrink-0 object-contain ${contrast?.url === url ? contrast.style : ''}`}
            onLoad={(event) => {
                if (url.startsWith('data:image/')) {
                    setContrast({ url, style: iconContrast(event.currentTarget) });
                }
            }}
            draggable={false}
            height={markSize}
            onError={() => setFailedUrl(url)}
            referrerPolicy="no-referrer"
            src={url}
            width={markSize}
        />
    );
}

function iconContrast(image: HTMLImageElement) {
    const canvas = document.createElement('canvas');
    canvas.width = markSize;
    canvas.height = markSize;
    const context = canvas.getContext('2d');
    if (!context) {
        return '';
    }
    context.drawImage(image, 0, 0, markSize, markSize);
    const pixels = context.getImageData(0, 0, markSize, markSize).data;
    let transparent = false;
    let brightest = 0;
    let darkest = 255;
    for (let index = 0; index < pixels.length; index += 4) {
        const alpha = pixels[index + 3] ?? 0;
        if (alpha < 128) {
            transparent = true;
            continue;
        }
        const red = pixels[index] ?? 0;
        const green = pixels[index + 1] ?? 0;
        const blue = pixels[index + 2] ?? 0;
        brightest = Math.max(brightest, red, green, blue);
        darkest = Math.min(darkest, red, green, blue);
        if (brightest - darkest > 48) {
            return '';
        }
    }
    if (!transparent || darkest > brightest) {
        return '';
    }
    if (brightest < 80) {
        return 'dark:invert';
    }
    return darkest > 175 ? 'invert dark:invert-0' : '';
}
