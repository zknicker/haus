import type { GeneratedAvatar } from '@haus/api/avatar-generation';
import { TextShimmer } from '@heroui-pro/react';
import { Skeleton } from '@heroui/react';
import { AlertCircleIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useReducedMotion } from 'motion/react';
import { EntityAvatar } from '../../../components/ui/entity-avatar.tsx';
import { Icon } from '../../../components/ui/icon.tsx';
import {
    type AvatarGenerationSession,
    latestRunSlot,
    stagedVariant,
} from './avatar-generation-session.ts';
import { AvatarStagePager } from './avatar-stage-pager.tsx';

export function AvatarGenerationStage({
    currentAvatarUrl,
    name,
    onStage,
    session,
}: {
    currentAvatarUrl: string | null;
    name: string;
    onStage: (slot: string) => void;
    session: AvatarGenerationSession;
}) {
    return (
        <div className="card-shell bg-surface-secondary relative flex aspect-square w-full items-center justify-center overflow-hidden">
            <StageContent currentAvatarUrl={currentAvatarUrl} name={name} session={session} />
            <AvatarStagePager onStage={onStage} session={session} />
        </div>
    );
}

function StageContent({
    currentAvatarUrl,
    name,
    session,
}: {
    currentAvatarUrl: string | null;
    name: string;
    session: AvatarGenerationSession;
}) {
    const variant = stagedVariant(session);
    if (variant) {
        const index = session.variants.indexOf(variant) + 1;
        return (
            <AvatarArt
                alt={`${name} avatar, variant ${index}`}
                avatar={variant.avatar}
                className="size-full"
                key={variant.id}
            />
        );
    }
    if (session.staged === latestRunSlot && session.run?.status === 'generating') {
        return <DrawingState />;
    }
    if (session.staged === latestRunSlot && session.run?.status === 'failed') {
        return (
            <div
                className="flex max-w-64 flex-col items-center gap-2 px-6 text-center"
                role="alert"
            >
                <Icon className="text-danger size-6" icon={AlertCircleIcon} />
                <p className="text-danger line-clamp-4 text-sm" title={session.run.error}>
                    {session.run.error}
                </p>
            </div>
        );
    }
    return (
        <div className="opacity-50">
            <EntityAvatar name={name} size={64} src={currentAvatarUrl} />
        </div>
    );
}

function DrawingState() {
    const reducedMotion = useReducedMotion();
    return (
        <>
            <Skeleton
                animationType={reducedMotion ? 'none' : 'shimmer'}
                className="absolute inset-0 size-full"
            />
            <output className="relative text-sm">
                {reducedMotion ? (
                    <span className="text-muted">Drawing…</span>
                ) : (
                    <TextShimmer className="text-muted">Drawing…</TextShimmer>
                )}
            </output>
        </>
    );
}

export function AvatarArt({
    alt,
    avatar,
    className,
}: {
    alt: string;
    avatar: GeneratedAvatar;
    className?: string;
}) {
    return (
        <img
            alt={alt}
            className={`${className ?? ''} fade-in animate-in [image-rendering:pixelated] motion-reduce:animate-none`}
            height={avatar.height}
            src={`data:${avatar.mediaType};base64,${avatar.bytesBase64}`}
            width={avatar.width}
        />
    );
}
