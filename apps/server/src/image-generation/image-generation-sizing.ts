import type {
    ImageGenerationModel,
    ImageGenerationRequest,
    ImageGenerationResolution,
    ImageGenerationSize,
    ImageGenerationSizing,
} from '@haus/api';
import { ImageGenerationRequestError } from './image-generation-errors.ts';

type ExactPixels = Extract<ImageGenerationSizing, { kind: 'exact-pixels' }>;

const openAiMinPixels = 655_360;
const openAiMaxPixels = 8_294_400;

const nominalLongEdge: Record<ImageGenerationResolution, number> = {
    '1K': 1024,
    '2K': 2048,
    '4K': 3840,
};

export function nominalLongEdgeOf(resolution: ImageGenerationResolution) {
    return nominalLongEdge[resolution];
}

export function resolutionClassOf(size: ImageGenerationSize) {
    const longEdge = Math.max(size.width, size.height);
    if (longEdge <= 1536) {
        return '1K' satisfies ImageGenerationResolution;
    }
    return (longEdge <= 3072 ? '2K' : '4K') satisfies ImageGenerationResolution;
}

export function renderedResolutionClass(
    model: Pick<ImageGenerationModel, 'sizing'>,
    request: Pick<ImageGenerationRequest, 'resolution'>,
    size: ImageGenerationSize
) {
    if (model.sizing.kind === 'aspect-resolution' && request.resolution) {
        return request.resolution;
    }
    return resolutionClassOf(size);
}

export function parseAspect(aspect: string) {
    const [width, height] = aspect.split(':').map(Number);
    if (!(width && height && Number.isInteger(width) && Number.isInteger(height))) {
        throw new ImageGenerationRequestError(`The aspect ${aspect} must read W:H, like 16:9.`);
    }
    return { height, width } satisfies { height: number; width: number };
}

export function reduceRatio(size: { height: number; width: number }) {
    const divisor = gcd(size.width, size.height);
    return { height: size.height / divisor, width: size.width / divisor };
}

export function nearestAspects(aspect: { height: number; width: number }, supported: string[]) {
    const target = Math.log(aspect.width / aspect.height);
    return supported
        .map((candidate) => {
            const parsed = parseAspect(candidate);
            return {
                candidate,
                distance: Math.abs(Math.log(parsed.width / parsed.height) - target),
            };
        })
        .sort((a, b) => a.distance - b.distance)
        .slice(0, 2)
        .map(({ candidate }) => candidate);
}

export function checkExactPixelSize(size: ImageGenerationSize, sizing: ExactPixels) {
    const long = Math.max(size.width, size.height);
    const short = Math.min(size.width, size.height);
    const reasons: string[] = [];
    if (size.width % sizing.multipleOf !== 0 || size.height % sizing.multipleOf !== 0) {
        reasons.push(`both edges must be multiples of ${sizing.multipleOf}`);
    }
    if (long > sizing.maxEdge) {
        reasons.push(`the longest edge is at most ${sizing.maxEdge}`);
    }
    if (long / short > sizing.maxRatio) {
        reasons.push(`the long:short ratio is at most ${sizing.maxRatio}:1`);
    }
    const pixels = size.width * size.height;
    if (pixels < openAiMinPixels || pixels > openAiMaxPixels) {
        reasons.push(
            `total pixels must be between ${openAiMinPixels.toLocaleString('en-US')} and ${openAiMaxPixels.toLocaleString('en-US')}`
        );
    }
    if (reasons.length === 0) {
        return null;
    }
    const nearest = nearestExactPixelSize(size, sizing);
    return `${size.width}x${size.height} is not renderable: ${reasons.join(', ')}. Nearest supported size: ${nearest.width}x${nearest.height}.`;
}

export function nearestExactPixelSize(size: ImageGenerationSize, sizing: ExactPixels) {
    let { height, width } = size;
    const long = Math.max(width, height);
    if (long > sizing.maxEdge) {
        const scale = sizing.maxEdge / long;
        width *= scale;
        height *= scale;
    }
    const clampedLong = Math.max(width, height);
    if (clampedLong / Math.min(width, height) > sizing.maxRatio) {
        if (width >= height) {
            height = width / sizing.maxRatio;
        } else {
            width = height / sizing.maxRatio;
        }
    }
    const pixels = width * height;
    if (pixels > openAiMaxPixels || pixels < openAiMinPixels) {
        const scale = Math.sqrt(
            (pixels > openAiMaxPixels ? openAiMaxPixels : openAiMinPixels) / pixels
        );
        width *= scale;
        height *= scale;
    }
    const snap = (edge: number) =>
        Math.min(
            Math.floor(sizing.maxEdge / sizing.multipleOf) * sizing.multipleOf,
            Math.max(sizing.multipleOf, Math.round(edge / sizing.multipleOf) * sizing.multipleOf)
        );
    const snapped = { height: snap(height), width: snap(width) };
    const stepKey = snapped.width >= snapped.height ? 'width' : 'height';
    while (
        snapped.width * snapped.height > openAiMaxPixels &&
        snapped[stepKey] > sizing.multipleOf
    ) {
        snapped[stepKey] -= sizing.multipleOf;
    }
    while (
        snapped.width * snapped.height < openAiMinPixels &&
        snapped[stepKey] + sizing.multipleOf <= sizing.maxEdge
    ) {
        snapped[stepKey] += sizing.multipleOf;
    }
    return snapped;
}

export function exactSizeForAspect(
    aspect: { height: number; width: number },
    resolution: ImageGenerationResolution,
    sizing: ExactPixels
) {
    const longEdge = nominalLongEdge[resolution];
    const shortEdge =
        (longEdge * Math.min(aspect.width, aspect.height)) / Math.max(aspect.width, aspect.height);
    const size =
        aspect.width >= aspect.height
            ? { height: shortEdge, width: longEdge }
            : { height: longEdge, width: shortEdge };
    if (Number.isInteger(shortEdge) && checkExactPixelSize(size, sizing) === null) {
        return size;
    }
    const nearest = nearestExactPixelSize(
        { height: Math.round(size.height), width: Math.round(size.width) },
        sizing
    );
    throw new ImageGenerationRequestError(
        `${aspect.width}:${aspect.height} at ${resolution} is not an exact size on this model. ` +
            `Nearest supported size: ${nearest.width}x${nearest.height}; pass it as --size.`
    );
}

function gcd(a: number, b: number) {
    let divisor = b;
    let dividend = a;
    while (divisor !== 0) {
        const remainder = dividend % divisor;
        dividend = divisor;
        divisor = remainder;
    }
    return dividend;
}
