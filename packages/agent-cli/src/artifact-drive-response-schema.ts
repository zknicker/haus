import {
    artifactCreatorSchema,
    artifactDownloadResultSchema,
    artifactMetadataSchema,
} from '@haus/api';
import * as z from 'zod';

const [agentCreator, userCreator] = artifactCreatorSchema.options;

const artifactCreatorResponseSchema = z.discriminatedUnion('type', [
    z.looseObject(agentCreator.shape),
    z.looseObject(userCreator.shape),
]);

export const artifactMetadataResponseSchema = z.looseObject({
    ...artifactMetadataSchema.shape,
    creator: artifactCreatorResponseSchema,
});

export const artifactPublishResultResponseSchema = z.looseObject({
    artifact: artifactMetadataResponseSchema,
});

export const artifactVersionsResultResponseSchema = z.looseObject({
    versions: z.array(artifactMetadataResponseSchema),
});

export const artifactDownloadResultResponseSchema = z.looseObject({
    ...artifactDownloadResultSchema.shape,
    artifact: artifactMetadataResponseSchema,
});
