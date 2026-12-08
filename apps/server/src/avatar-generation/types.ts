import type { AvatarMediaType } from '@haus/api/avatar';

export interface AvatarProviderRequest {
    model: 'gpt-image-2';
    numberOfImages: 1;
    outputFormat: 'png';
    prompt: string;
}

export interface AvatarImageProvider {
    readonly available: boolean;
    generate(request: AvatarProviderRequest): Promise<{
        bytes: Uint8Array;
        mediaType: AvatarMediaType;
    }>;
}

export interface AvatarGenerationLogEvent {
    actorAgentId: string;
    byteSize?: number;
    durationMs: number;
    height?: number;
    mediaType?: AvatarMediaType;
    model: 'gpt-image-2';
    outcome: 'busy' | 'output_invalid' | 'provider_failed' | 'success' | 'unavailable';
    requestId: string;
    serverId: string;
    width?: number;
}

export type AvatarGenerationLogger = (event: AvatarGenerationLogEvent) => void;
